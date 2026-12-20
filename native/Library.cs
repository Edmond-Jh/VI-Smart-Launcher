using System;
using System.IO;
using System.Linq;
using System.Collections.Generic;
using System.Threading;
using System.Diagnostics;
using System.Drawing;
using System.Windows.Forms;

namespace VI {
internal static partial class Launcher {
    sealed class Entry {
        public string id {get;set;}
        public string name {get;set;}
        public string notes {get;set;}
        public string path {get;set;}
        public string hash {get;set;}
        public string cover {get;set;}
        public bool favorite {get;set;}
        public bool confirmLaunch {get;set;}
        public long last {get;set;}
        public long elapsed {get;set;}
        public int pid {get;set;}
        public long started {get;set;}
    }
    static readonly Mutex shelf=new Mutex(false,@"Local\VI-Smart-Launcher-Library-v1");
    static int sessions;
    static bool Playing(){return Volatile.Read(ref sessions)>0;}
    static long Now(){return DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();}
    static Entry CreateEntry(Pinned file){
        return new Entry{id=Guid.NewGuid().ToString("N"),path=file.path,hash=file.hash,
            name=Path.GetFileNameWithoutExtension(file.path),notes=""};
    }
    static bool Alive(Entry game){
        if(game.pid==0)return false;
        try{
            using(var p=Process.GetProcessById(game.pid))
                return !p.HasExited && p.StartTime.ToUniversalTime().Ticks==game.started;
        }catch(ArgumentException){return false;}
        catch(InvalidOperationException){return false;}
        catch(System.ComponentModel.Win32Exception){return true;}
    }
    // Serialize read-modify-write even when two launcher windows are open.
    static List<Entry> Library(Action<List<Entry>> change=null){
        try{if(!shelf.WaitOne(5000))throw new InvalidOperationException("busy");}
        catch(AbandonedMutexException){}
        try{
            var raw=db.Get("library");
            var list=raw==""?new List<Entry>():Json().Deserialize<List<Entry>>(raw);
            if(raw==""){
                var legacy=db.Get("pinned");
                if(legacy!="")list.Add(CreateEntry(Json().Deserialize<Pinned>(legacy)));
            }
            if(change!=null)change(list);
            if(raw==""||change!=null)db.Set("library",Json().Serialize(list));
            if(raw=="")db.Set("pinned","");
            foreach(var g in list)if(!Alive(g))g.pid=0;
            return list;
        }finally{shelf.ReleaseMutex();}
    }
    static Entry Find(List<Entry> games,string id){
        var g=games.FirstOrDefault(e=>e.id==id);
        if(g==null)throw new InvalidOperationException("missing");
        return g;
    }
    static void Promote(List<Entry> games,Entry g){games.Remove(g);games.Insert(0,g);}
    static List<Entry> AddGame(Pinned file){
        return Library(games=>{
            var g=games.Find(x=>String.Equals(x.path,file.path,StringComparison.OrdinalIgnoreCase));
            if(g==null){
                g=CreateEntry(file);
                games.Add(g);
            }
            if(Alive(g))throw new InvalidOperationException("playing");
            g.hash=file.hash;
        });
    }
    static List<Entry> Edit(string key,string body){
        var profile=key=="profile"?Json().Deserialize<Entry>(body):null;
        var list=Library(games=>{
            var g=Find(games,profile==null?body:profile.id);
            switch(key){
                case "profile":
                    if(String.IsNullOrWhiteSpace(profile.name)||profile.name.Length>100||
                        profile.notes==null||profile.notes.Length>1000)throw new InvalidOperationException("invalid");
                    g.name=profile.name.Trim();g.notes=profile.notes;g.confirmLaunch=profile.confirmLaunch;break;
                case "favorite":g.favorite=!g.favorite;break;
                case "remove":
                    if(Alive(g))throw new InvalidOperationException("playing");
                    games.Remove(g);break;
                case "select-game":Promote(games,g);break;
                case "clear-cover":g.cover=null;break;
            }
        });
        if(key=="remove"||key=="clear-cover")db.Set("cover/"+body,"");
        return list;
    }
    static bool Folder(string id){
        var g=Find(Library(),id);
        if(!Local(g.path))throw new InvalidOperationException("missing");
        Process.Start(new ProcessStartInfo(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows),"explorer.exe"),
            "/select,\""+g.path+"\""){UseShellExecute=false});
        return true;
    }
    static List<Entry> Run(string id){
        var g=Find(Library(),id);
        if(!Local(g.path)||!g.path.EndsWith(".exe",StringComparison.OrdinalIgnoreCase))throw new InvalidOperationException("missing");
        using(var fs=File.Open(g.path,FileMode.Open,FileAccess.Read,FileShare.Read)){
            if(g.hash!=Device.Digest(fs))throw new InvalidOperationException("changed");
            return Library(games=>{
                var item=Find(games,id);
                if(Alive(item))throw new InvalidOperationException("playing");
                bool managed=g.hash==ProjectHash;
                if(managed)VerifyProject(Path.GetDirectoryName(g.path));
                var process=Process.Start(new ProcessStartInfo(g.path){UseShellExecute=managed,WorkingDirectory=Path.GetDirectoryName(g.path)});
                if(process==null)throw new InvalidOperationException("failed");
                var watch=Stopwatch.StartNew();
                item.last=Now();item.pid=process.Id;
                try{item.started=process.StartTime.ToUniversalTime().Ticks;}
                catch(InvalidOperationException){item.started=0;}
                catch(System.ComponentModel.Win32Exception){item.started=0;}
                Interlocked.Increment(ref sessions);
                ThreadPool.QueueUserWorkItem(_=>{
                    try{
                        process.WaitForExit();
                        watch.Stop();
                        Library(rows=>{
                            var row=rows.Find(x=>x.id==id);
                            if(row==null)return;
                            row.elapsed+=watch.ElapsedMilliseconds;
                            if(row.pid==process.Id && row.last==item.last)row.pid=0;
                        });
                    }catch(Exception ex){Debug.WriteLine(ex);}
                    finally{process.Dispose();Interlocked.Decrement(ref sessions);}
                });
            });
        }
    }
    static string Thumbnail(string path){
        if(!Local(path)||new FileInfo(path).Length>12*1024*1024)throw new InvalidOperationException("image");
        using(var source=Image.FromFile(path)){
            if((long)source.Width*source.Height>40000000)throw new InvalidOperationException("image");
            using(var bmp=new Bitmap(600,360))
            using(var canvas=Graphics.FromImage(bmp))
            using(var bytes=new MemoryStream()){
                float k=Math.Max(600f/source.Width,360f/source.Height);
                var w=source.Width*k;var h=source.Height*k;
                canvas.InterpolationMode=System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
                canvas.DrawImage(source,(600-w)/2,(360-h)/2,w,h);
                bmp.Save(bytes,System.Drawing.Imaging.ImageFormat.Jpeg);
                return Convert.ToBase64String(bytes.ToArray());
            }
        }
    }
    static object Cover(string id){
        Find(Library(),id);
        string path=null;
        var thread=new Thread(new ThreadStart(delegate{
            try{
                using(var picker=new OpenFileDialog{Filter="Cover image|*.jpg;*.jpeg;*.png",RestoreDirectory=true,DereferenceLinks=false})
                    if(picker.ShowDialog()==DialogResult.OK)path=picker.FileName;
            }catch(Exception ex){Debug.WriteLine(ex);}
        }));
        thread.SetApartmentState(ApartmentState.STA);thread.Start();thread.Join();
        if(path==null)return null;
        var data=Thumbnail(path);
        return Library(rows=>{
            var g=Find(rows,id);
            db.Set("cover/"+id,data);g.cover=Guid.NewGuid().ToString("N");
        });
    }
}
}
