using System;
using System.IO;
using System.Reflection;
using System.Threading;
using VI;
internal static class Probe {
    const BindingFlags Flags=BindingFlags.NonPublic|BindingFlags.Static;
    static object Call(string method,params object[] values){
        return typeof(Launcher).GetMethod(method,Flags).Invoke(null,values);
    }
    static void Check(bool yes){if(!yes)throw new Exception("Test failed");}
    static void Denied(string code,string method,params object[] values){
        try{Call(method,values);throw new Exception("Should have been rejected");}
        catch(TargetInvocationException ex){Check(ex.InnerException.Message==code);}
    }
    static void RejectUpdate(Action action){
        try{action();throw new Exception("Unsafe update accepted");}
        catch(InvalidOperationException e){Check(e.Message=="update-invalid");}
    }
    static void TestUpdate(string root,bool live){
        var current=new Version(0,9,0,0);
        var hash=new string('a',64);
        string json="{\"tag_name\":\"v0.10.0\",\"draft\":false,\"prerelease\":false,"+
            "\"assets\":[{\"name\":\"Setup.exe\",\"size\":123,\"digest\":\"sha256:"+hash+"\"}]}";
        Check(Updater.Parse(json,current).Hash==hash);
        Check(Updater.Parse(json,new Version(0,10,0,0))==null);
        Check(Updater.Parse(json,new Version(1,0,0,0))==null);
        foreach(var bad in new[]{json.Replace("false","true"),json.Replace("v0.10.0","v0.10.0-beta"),
            json.Replace("Setup.exe","Other.exe"),json.Replace(hash,"abc"),json.Replace("123","99999999")})
            RejectUpdate(()=>Updater.Parse(bad,current));
        Check(Updater.AllowedRedirect(new Uri("https://release-assets.githubusercontent.com/download")));
        Check(!Updater.AllowedRedirect(new Uri("http://release-assets.githubusercontent.com/download")));
        Check(!Updater.AllowedRedirect(new Uri("https://release-assets.githubusercontent.com.example.org/download")));
        var marked=Path.Combine(root,"zone-test.tmp");
        File.WriteAllText(marked,"fixture");
        Updater.MarkInternet(marked);
        Check(File.ReadAllText(marked)=="fixture");
        using(var file=File.OpenRead("dist/Setup.exe")){
            var version=System.Diagnostics.FileVersionInfo.GetVersionInfo(file.Name).FileVersion;
            var package=new Updater.Package{Tag="v"+new Version(version).ToString(3),Size=file.Length,Hash=Device.Digest(file)};
            file.Position=0;Updater.Verify(package,file);
            file.Position=0;package.Tag="v0.0.0";RejectUpdate(()=>Updater.Verify(package,file));
            file.Position=0;package.Tag="v"+new Version(version).ToString(3);package.Hash=hash;
            RejectUpdate(()=>Updater.Verify(package,file));
        }
        Console.WriteLine("Updater PASS: version order, release metadata, redirect, file version and SHA-256");
        if(live){
            var package=Updater.Latest(new Version(0,0,0));
            var path=Path.Combine(root,"download.tmp");
            try{
                Updater.Download(package,path);
                using(var file=File.OpenRead(path))Updater.Verify(package,file);
                Console.WriteLine("Verified GitHub installer without execution: "+package.Tag);
            }finally{File.Delete(path);}
        }
    }
    public static int Main(string[] args){
        try{
            string root=Path.GetFullPath(args[0]);
            Denied("invalid","Dispatch","discover","");
            Denied("invalid","Dispatch","import-game","");
            var found=new System.Collections.Generic.HashSet<string>();
            var good=Path.Combine(root,"Games","GTA VI - Test","bin");
            Directory.CreateDirectory(good);
            string candidate=Path.Combine(good,"GTA6.exe");
            File.Copy(Path.Combine(root,"Test Game.exe"),candidate);
            File.WriteAllText(Path.Combine(good,"GTAVI.exe"),"invalid");
            Directory.CreateDirectory(Path.Combine(root,"GTA V"));
            File.Copy(candidate,Path.Combine(root,"GTA V","GTA6.exe"));
            Call("ScanVI",root,found);
            Check(found.Count==1 && found.Contains(candidate));
            Denied("local","Dispatch","save-vi",candidate);
            TestUpdate(root,args.Length>1 && args[1]=="--live-update");
            string sample=Path.Combine(root,"Test Game.exe");
            string marker=Path.Combine(root,"launched.txt");
            using(var store=new Store(root)){
                typeof(Launcher).GetField("db",Flags).SetValue(null,store);
                using(var temp=new MemoryStream(new byte[]{97,98,99}))Check(Device.Digest(temp)=="ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
                string invalid=Path.Combine(root,"bad.exe");
                File.WriteAllText(invalid,"not executable");
                Denied("local","RecordFile",invalid,true);
                var json=new System.Web.Script.Serialization.JavaScriptSerializer();
                string hash;
                using(var fs=File.OpenRead(sample))hash=Device.Digest(fs);
                store.Set("pinned",json.Serialize(new{path=sample,hash=hash}));
                Func<dynamic[]> games=()=>json.Deserialize<dynamic[]>(store.Get("library"));
                Call("Dispatch","library","");
                Check(games().Length==1&&store.Get("pinned")=="");
                string id=games()[0]["id"];
                string other=Path.Combine(root,"Second.exe");
                File.Copy(sample,other);
                Call("RecordFile",other,true);
                Call("RecordFile",sample,true);
                Check(games().Length==2&&games()[0]["id"]==id);
                Call("Dispatch","favorite",id);
                Call("Dispatch","profile",json.Serialize(new{id=id,name="First",notes="High",path=other}));
                Check(games()[0]["favorite"]&&games()[0]["path"]==sample&&games()[0]["name"]=="First");
                string second=games()[1]["id"];
                Call("Dispatch","select-game",second);
                Check(games()[0]["id"]==second);
                Denied("missing","Run","bogus");
                Call("Run",id);
                Denied("playing","Run",id);
                for(int i=0;i<60&&!File.Exists(marker);i++)Thread.Sleep(100);
                Check(File.Exists(marker));
                for(int i=0;i<60&&(bool)Call("Playing");i++)Thread.Sleep(100);
                Check(games()[0]["id"]==second&&games()[1]["elapsed"]>=300&&games()[1]["last"]>0&&games()[0]["elapsed"]==0);
                File.AppendAllText(sample,"changed");
                Denied("changed","Run",id);
                File.Move(sample,sample+".test");
                Denied("missing","Run",id);
                Call("Dispatch","remove",id);
                Check(games().Length==1&&games()[0]["id"]==second);
                Call("Dispatch","remove",second);
                Check(games().Length==0&&File.Exists(other));
                Denied("no-package","Dispatch","install-project","untrusted");
                try {
                    Launcher.InstallProject(root,(uri,size,path)=>File.WriteAllText(path,"rejected"));
                    throw new Exception("Invalid download accepted");
                }catch(InvalidOperationException ex){Check(ex.Message=="package-invalid");}
                Check(games().Length==0);
                using(var stream=new MemoryStream()){
                    using(var zip=new System.IO.Compression.ZipArchive(stream,System.IO.Compression.ZipArchiveMode.Create,true))
                        zip.CreateEntry("../escape.txt");
                    stream.Position=0;
                    try{Launcher.ExtractPackage(stream,Path.Combine(root,"Projects"));throw new Exception("Invalid path accepted");}
                    catch(InvalidDataException){}
                }
                Check(!File.Exists(Path.Combine(root,"escape.txt")));
                if(args.Length>1 && (args[1]=="--project-archive"||args[1]=="--live-project")){
                    if(args[1]=="--live-project")Launcher.InstallProject(root,Updater.DownloadAsset);
                    else Launcher.InstallProject(root,(uri,size,path)=>File.Copy(args[2],path));
                    Check(games().Length==1&&games()[0]["hash"]==Launcher.ProjectHash);
                    Launcher.InstallProject(root,(uri,size,path)=>{throw new Exception("Unnecessary download");});
                    Check(games().Length==1);
                    Console.WriteLine("Project PASS: archive verification, extraction, profile and repeat install without execution");
                }
                string image=Path.Combine(root,"cover.png");
                using(var bmp=new System.Drawing.Bitmap(24,16))bmp.Save(image,System.Drawing.Imaging.ImageFormat.Png);
                Check(Convert.FromBase64String((string)Call("Thumbnail",image))[0]==255);
                Console.WriteLine("Library PASS: migration, duplicate, profile, selection, sessions, removal, and cover");
            }
            Console.WriteLine("Native PASS: SHA-256, invalid file, local launch, changed and missing file, unlink");
            return 0;
        }catch(Exception e){Console.Error.WriteLine(e);return 1;}
    }
}
