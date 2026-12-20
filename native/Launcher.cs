using System;
using System.Net;
using System.Net.Sockets;
using System.IO;
using System.Reflection;
using System.Text;
using System.Windows.Forms;
using System.Threading;
using System.Diagnostics;
using System.Web.Script.Serialization;
using System.Linq;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Security.Cryptography;

[assembly:AssemblyTitle("VI Smart Launcher")]
[assembly:AssemblyProduct("VI Smart Launcher")]
[assembly:AssemblyDescription("Designed and created by Edmond")]

namespace VI {
internal static partial class Launcher {
    const int MaxBody=3145728;
    static readonly Encoding Utf8=new UTF8Encoding(false,true);
    static readonly string Prefix="/"+Guid.NewGuid().ToString("N")+"/";
    static string host;
    static Store db;
    static Pinned pickedFile;
    static int busy;
    static long lastSeen;
    static bool testing;
    static volatile bool updating;
    static readonly Version Current=typeof(Launcher).Assembly.GetName().Version;
    static readonly Dictionary<string,byte[]> assets=new Dictionary<string,byte[]>();
    static JavaScriptSerializer Json(){return new JavaScriptSerializer{MaxJsonLength=MaxBody*3};}
    static byte[] Encode(object data){return Utf8.GetBytes(Json().Serialize(data));}
    static void Touch(){Interlocked.Exchange(ref lastSeen,Stopwatch.GetTimestamp());}
    static string Root {get{return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"VI Smart Launcher");}}
    [DllImport("user32.dll")]static extern bool SetProcessDPIAware();
    [STAThread] static int Main(string[] args) {
        try {
            SetProcessDPIAware();
            Application.EnableVisualStyles();
            testing=args.Length==2&&args[0]=="--test-server";
            var root=testing?Path.GetFullPath(args[1]):Root;
            if(args.Length==2&&args[0]=="--scan"){
                File.WriteAllBytes(args[1],Encode(Device.Scan()));return 0;
            }
            foreach(string name in new[]{"index.html","main.js","style.css","bay.webp","app.ico","notices.txt"}){
                using(Stream s=Assembly.GetExecutingAssembly().GetManifestResourceStream(name))
                using(var copy=new MemoryStream()){s.CopyTo(copy);assets[name]=copy.ToArray();}
            }
            db=new Store(root);
            using(db) {
                var server=StartLocalServer();
                host="127.0.0.1:"+((IPEndPoint)server.LocalEndpoint).Port;
                string url="http://"+host+Prefix;
                Touch();
                if(testing)File.WriteAllText(Path.Combine(root,"endpoint.txt"),url);
                else OpenWindow(url);
                while((Stopwatch.GetTimestamp()-Interlocked.Read(ref lastSeen))/Stopwatch.Frequency<(testing?900:180)||busy!=0||Playing()){
                    if(updating)break;
                    if(!server.Pending()){Thread.Sleep(65);continue;}
                    var client=server.AcceptTcpClient();
                    ThreadPool.QueueUserWorkItem(_=>Handle(client));
                }
                server.Stop();
            }
            return 0;
        }catch(Exception e){
            if(testing) File.WriteAllText(Path.Combine(Path.GetFullPath(args[1]),"startup-error.txt"),e.ToString());
            else MessageBox.Show(e.Message,"VI Smart Launcher",MessageBoxButtons.OK,MessageBoxIcon.Error);
            return 1;
        }
    }
    static TcpListener StartLocalServer(){
        // Some Windows dynamic ranges include browser-blocked ports such as 2049.
        var random=new Random();
        for(int i=0;i<32;i++){
            var listener=new TcpListener(IPAddress.Loopback,random.Next(49152,65536));
            listener.ExclusiveAddressUse=true;
            try{listener.Start(12);return listener;}
            catch(SocketException){listener.Stop();}
        }
        throw new IOException("No local port available.");
    }
    static void OpenWindow(string url){
        foreach(string relative in new[]{@"Google\Chrome\Application\chrome.exe",@"Microsoft\Edge\Application\msedge.exe"}){
            foreach(var baseDir in new[]{Environment.SpecialFolder.ProgramFiles,Environment.SpecialFolder.ProgramFilesX86}){
                string browser=Path.Combine(Environment.GetFolderPath(baseDir),relative);
                if(!File.Exists(browser))continue;
                try {
                    Process.Start(new ProcessStartInfo(browser,"--app="+url+" --window-size=1280,860"){UseShellExecute=false});
                    return;
                } catch(System.ComponentModel.Win32Exception) {}
            }
        }
        Process.Start(new ProcessStartInfo(url){UseShellExecute=true});
    }
    static void Reply(Stream s,string type,byte[] bytes,string status="200 OK"){
        string headers="HTTP/1.1 "+status+"\r\nConnection: close\r\nContent-Type: "+type+"\r\nContent-Length: "+bytes.Length+
            "\r\nReferrer-Policy: no-referrer\r\nCache-Control: no-store\r\nX-Frame-Options: DENY\r\nX-Content-Type-Options: nosniff\r\nCross-Origin-Resource-Policy: same-origin\r\nContent-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'\r\n\r\n";
        var h=Encoding.ASCII.GetBytes(headers);
        s.Write(h,0,h.Length);s.Write(bytes,0,bytes.Length);
    }
    static void Reject(Stream s){Reply(s,"text/plain",new byte[0],"403 Forbidden");}
    static void Handle(TcpClient client){
        using(client)try {
            client.ReceiveTimeout=4500;client.SendTimeout=10000;
            using(var s=client.GetStream()){
                var head=new byte[16384];int n=0;
                while(n<head.Length){
                    int b=s.ReadByte(); if(b<0)return;
                    head[n++]=(byte)b;
                    if(n>=4&&head[n-4]==13&&head[n-3]==10&&head[n-2]==13&&head[n-1]==10)break;
                }
                if(n==head.Length){Reject(s);return;}
                var lines=Encoding.ASCII.GetString(head,0,n).Split(new[]{"\r\n"},StringSplitOptions.RemoveEmptyEntries);
                var req=lines[0].Split(' ');
                var headers=new System.Collections.Specialized.NameValueCollection();
                foreach(var line in lines.Skip(1)){int i=line.IndexOf(':');if(i>0)headers.Add(line.Substring(0,i),line.Substring(i+1).Trim());}
                if(headers["Host"]!=host||req.Length!=3||!req[1].StartsWith(Prefix,StringComparison.Ordinal)||headers["Transfer-Encoding"]!=null){Reject(s);return;}
                string key=req[1].Substring(Prefix.Length);
                if(req[0]=="GET"){
                    if(System.Text.RegularExpressions.Regex.IsMatch(key,@"\Acover/[a-f0-9]{32}\?v=[a-f0-9]{32}\z")){
                        Reply(s,"image/jpeg",Convert.FromBase64String(db.Get(key.Split('?')[0])));return;
                    }
                    if(key=="")key="index.html";
                    if(!assets.ContainsKey(key)){Reject(s);return;}
                    string type=key=="bay.webp"?"image/webp":key=="app.ico"?"image/x-icon":key=="main.js"?"application/javascript":key=="style.css"?"text/css":key=="index.html"?"text/html":"text/plain";
                    Reply(s,type,assets[key]);return;
                }
                int len;
                if(req[0]!="POST"||headers["Origin"]!="http://"+host||headers["X-VI"]!="1"||!int.TryParse(headers["Content-Length"],out len)||len<0||len>MaxBody){Reject(s);return;}
                var input=new byte[len]; int pos=0;
                while(pos<len){int r=s.Read(input,pos,len-pos);if(r==0)return;pos+=r;}
                Touch();
                try{
                    var output=Dispatch(key,Utf8.GetString(input));
                    try{Reply(s,"application/json; charset=utf-8",Encode(new{ok=true,value=output}));}
                    finally{if(key=="install-update")updating=true;}
                }catch(Exception ex){
                    string code=ex is WebException?NetworkError((WebException)ex):ex is InvalidOperationException?ex.Message:"failed";
                    Reply(s,"application/json; charset=utf-8",Encode(new{ok=false,error=code}));
                }
            }
        } catch { /* A closed or invalid client has no effect on future sessions. */ }
    }
    static object Dispatch(string key,string body){
        switch(key){
            case "ping":return true;
            case "state":return new{machine=Device.Scan(),prefs=db.Get("prefs"),cache=db.Get("cache"),games=Library(),project=new{id="vodka",label=ProjectLabel,hash=ProjectHash},file=""};
            case "library":return Library();
            case "scan":return Device.Scan();
            case "detect-vi":return testing ? new string[0] : DetectVI();
            case "check-update":
                var package=Updater.Latest(Current);
                if(package==null)return null;
                return new{tag=package.Tag,hash=package.Hash,size=package.Size};
            case "prefs":if(body.Length>4096)throw new IOException();db.Set(key,body);return true;
            case "cache":db.Set(key,body);return true;
            case "feed":return Fetch("https://portwatch-vi.xyz/data/community.json",12000);
            case "catalog":return Fetch("https://portwatch-vi.xyz/api/lab/builds",12000);
            case "release":
                if(!System.Text.RegularExpressions.Regex.IsMatch(body,@"\A[a-zA-Z0-9][a-zA-Z0-9-]{0,38}/[a-zA-Z0-9_][a-zA-Z0-9._-]{0,99}\z"))
                    throw new InvalidOperationException("invalid");
                return Fetch("https://api.github.com/repos/"+body+"/releases/latest",6000);
        }
        if(testing)throw new InvalidOperationException("test-mode");
        if(Interlocked.CompareExchange(ref busy,1,0)!=0)throw new InvalidOperationException("busy");
        try{
            switch(key){
                case "add":case "verify":return Choose(key=="add");
                case "save-vi":
                    lock(scanLock){
                        if(!detected.Contains(body))throw new InvalidOperationException("local");
                    }
                    return RecordFile(body,true);
                case "profile":case "favorite":case "remove":case "select-game":case "clear-cover":
                    return Edit(key,body);
                case "folder":return Folder(body);
                case "cover":return Cover(body);
                case "launch":return Run(body);
                case "install-project":
                    if(body!="vodka")throw new InvalidOperationException("no-package");
                    return InstallProject(Root,Updater.DownloadAsset);
                case "install-update":
                    if(Playing())throw new InvalidOperationException("playing");
                    Updater.Install(Current,body,Root);return true;
                case "defender":return Defender();
            }
            throw new InvalidOperationException("invalid");
        }finally{Touch();Interlocked.Exchange(ref busy,0);}
    }
    static string NetworkError(WebException e){
        using(var response=e.Response as HttpWebResponse){
            if(response!=null){
                int status=(int)response.StatusCode;
                if(status==403||status==429)return "limited";
                if(status==404||status==451)return "unlisted";
                return "offline";
            }
        }
        if(e.Status==WebExceptionStatus.NameResolutionFailure)return "dns";
        if(e.Status==WebExceptionStatus.Timeout)return "timeout";
        if(e.Status==WebExceptionStatus.TrustFailure||e.Status==WebExceptionStatus.SecureChannelFailure)return "tls";
        return "offline";
    }
    internal static string Fetch(string url,int timeout){
        ServicePointManager.SecurityProtocol=SecurityProtocolType.Tls12;
        var req=(HttpWebRequest)WebRequest.Create(url);
        req.AllowAutoRedirect=false;req.Timeout=timeout;req.ReadWriteTimeout=timeout;
        req.UserAgent="VI-Smart-Launcher/"+typeof(Launcher).Assembly.GetName().Version.ToString(3);req.Accept="application/json";
        req.CachePolicy=new System.Net.Cache.RequestCachePolicy(System.Net.Cache.RequestCacheLevel.NoCacheNoStore);
        req.AutomaticDecompression=DecompressionMethods.GZip|DecompressionMethods.Deflate;
        var watch=Stopwatch.StartNew();
        using(var response=(HttpWebResponse)req.GetResponse()){
            if(response.StatusCode!=HttpStatusCode.OK)throw new InvalidOperationException("offline");
            using(var stream=response.GetResponseStream())using(var bytes=new MemoryStream()){
                byte[] buf=new byte[32768]; int count;
                while((count=stream.Read(buf,0,buf.Length))>0){
                    if(watch.ElapsedMilliseconds>timeout)throw new InvalidOperationException("timeout");
                    if(bytes.Length+count>MaxBody/2)throw new InvalidOperationException("format");
                    bytes.Write(buf,0,count);
                }
                return Utf8.GetString(bytes.ToArray()).TrimStart('\uFEFF');
            }
        }
    }
    sealed class Pinned{public string path{get;set;}public string hash{get;set;}}
    static bool Local(string path){
        if(!Path.IsPathRooted(path)||path.StartsWith(@"\\")||path.IndexOf(':',2)>=0||!File.Exists(path))return false;
        var drive=new DriveInfo(Path.GetPathRoot(path));
        if(drive.DriveType!=DriveType.Fixed && drive.DriveType!=DriveType.Removable)return false;
        for(string p=path;p!=null;p=Path.GetDirectoryName(p))
            if((File.GetAttributes(p)&FileAttributes.ReparsePoint)!=0)return false;
        return true;
    }
    static readonly object scanLock=new object();
    static HashSet<string> detected=new HashSet<string>();
    static string[] DetectVI(){
        if(!Monitor.TryEnter(scanLock))throw new InvalidOperationException("busy");
        try{
            var results=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach(var drive in DriveInfo.GetDrives()){
                try{
                    if(drive.DriveType==DriveType.Fixed && drive.IsReady)
                        ScanVI(drive.RootDirectory.FullName,results);
                }catch(IOException){}catch(UnauthorizedAccessException){}
            }
            detected=results;
            return results.OrderBy(p=>p).ToArray();
        }finally{Monitor.Exit(scanLock);}
    }
    static string PlainFolder(string root,string relative){
        foreach(string part in relative.Split('\\')){
            root=Path.Combine(root,part);
            if(!Directory.Exists(root)||(File.GetAttributes(root)&FileAttributes.ReparsePoint)!=0)return null;
        }
        return root;
    }
    static void ScanVI(string root,HashSet<string> results){
        string[] folders={"","Games","Rockstar Games",@"Games\Rockstar Games",@"Program Files\Rockstar Games",
            @"Program Files (x86)\Rockstar Games","Epic Games",@"Program Files\Epic Games",
            @"SteamLibrary\steamapps\common",@"Program Files (x86)\Steam\steamapps\common"};
        foreach(string folder in folders){
            try{
                string parent=PlainFolder(root,folder);
                if(parent==null)continue;
                foreach(string dir in Directory.EnumerateDirectories(parent).Take(1024)){
                    if(results.Count>=64)return;
                    if(!System.Text.RegularExpressions.Regex.IsMatch(Path.GetFileName(dir),
                        @"^(?:gta|grand[\s._-]*theft[\s._-]*auto)[\s._-]*(?:6|vi)(?:$|[\s._\-(])",
                        System.Text.RegularExpressions.RegexOptions.IgnoreCase|System.Text.RegularExpressions.RegexOptions.CultureInvariant))continue;
                    foreach(string relative in new[]{"","bin","x64",@"bin\x64"}){
                        try{
                            if(PlainFolder(dir,"")==null)break;
                            string path=PlainFolder(dir,relative);
                            if(path==null)continue;
                            foreach(string name in new[]{"GTA6.exe","GTAVI.exe","GTA VI.exe","GTA 6.exe","Grand Theft Auto VI.exe","Grand Theft Auto 6.exe"}){
                                var file=Path.Combine(path,name);
                                if(!Local(file))continue;
                                using(var stream=File.OpenRead(file)){
                                    if(stream.ReadByte()==77 && stream.ReadByte()==90)results.Add(file);
                                }
                                if(results.Count>=64)return;
                            }
                        }catch(IOException){}catch(UnauthorizedAccessException){}
                    }
                }
            }catch(IOException){}catch(UnauthorizedAccessException){}
        }
    }
    static object Choose(bool game){
        string path=null;
        Exception error=null;
        var thread=new Thread(new ThreadStart(delegate{
            try{
                using(var owner=new Form{TopMost=true,ShowInTaskbar=false,Opacity=0,Width=1,Height=1,StartPosition=FormStartPosition.CenterScreen})
                using(var picker=new OpenFileDialog{Title=game?"Select your trusted GTA VI executable":"Choose a file for local verification",Filter=game?"Windows application (*.exe)|*.exe":"All files (*.*)|*.*",CheckFileExists=true,RestoreDirectory=true,DereferenceLinks=false}){
                    owner.Show();
                    if(picker.ShowDialog(owner)==DialogResult.OK)path=picker.FileName;
                }
            }catch(Exception e){error=e;}
        }));
        thread.SetApartmentState(ApartmentState.STA);thread.Start();thread.Join();
        if(error!=null)throw error;
        if(path==null)return null;
        return RecordFile(path,game);
    }
    static object RecordFile(string path,bool game){
        if(!Local(path)||(game&&!path.EndsWith(".exe",StringComparison.OrdinalIgnoreCase)))throw new InvalidOperationException("local");
        using(var fs=File.Open(path,FileMode.Open,FileAccess.Read,FileShare.Read)){
            if(game){if(fs.ReadByte()!=77||fs.ReadByte()!=90)throw new InvalidOperationException("local");fs.Position=0;}
            var file=new Pinned{path=path,hash=Device.Digest(fs)};
            if(game)return AddGame(file);
            pickedFile=file;
            return file;
        }
    }
    static int Defender(){
        string path=pickedFile==null?null:pickedFile.path;
        if(path==null||!Local(path))throw new InvalidOperationException("missing");
        string scanner=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),@"Windows Defender\MpCmdRun.exe");
        if(!File.Exists(scanner))throw new InvalidOperationException("no-defender");
        using(var file=File.Open(path,FileMode.Open,FileAccess.Read,FileShare.Read)){
        if(Device.Digest(file)!=pickedFile.hash)throw new InvalidOperationException("changed");
        using(var p=Process.Start(new ProcessStartInfo(scanner,"-Scan -ScanType 3 -File \""+path+"\" -DisableRemediation"){UseShellExecute=false,CreateNoWindow=true,WorkingDirectory=Path.GetDirectoryName(scanner)})){
            if(!p.WaitForExit(180000))throw new InvalidOperationException("timeout");
            return p.ExitCode;
        }
        }
    }
}
}
