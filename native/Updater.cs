using System;
using System.IO;
using System.Net;
using System.Diagnostics;
using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;

namespace VI {
internal static class Updater {
    const string Repo="Edmond-Jh/VI-Smart-Launcher";
    const string Api="https://api.github.com/repos/"+Repo+"/releases/latest";
    const int Limit=32*1024*1024;
    internal sealed class Asset {
        public string name {get;set;}
        public string digest {get;set;}
        public long size {get;set;}
    }
    internal sealed class Release {
        public string tag_name {get;set;}
        public bool? draft {get;set;}
        public bool? prerelease {get;set;}
        public Asset[] assets {get;set;}
    }
    internal sealed class Package {
        public string Tag, Hash;
        public long Size;
    }
    static InvalidOperationException Invalid(){return new InvalidOperationException("update-invalid");}
    internal static Package Parse(string json, Version current){
        var r=new JavaScriptSerializer().Deserialize<Release>(json);
        Version version;
        if(r==null || r.draft!=false || r.prerelease!=false || r.tag_name==null ||
            !Regex.IsMatch(r.tag_name,@"\Av[0-9]{1,5}\.[0-9]{1,5}\.[0-9]{1,5}\z") ||
            !Version.TryParse(r.tag_name.Substring(1),out version) || "v"+version!=r.tag_name ||
            version.Major>65534 || version.Minor>65534 || version.Build>65534)throw Invalid();
        if(version<=current)return null;
        Package found=null;
        foreach(var a in r.assets??new Asset[0]){
            if(a==null || a.name!="Setup.exe")continue;
            if(found!=null || a.size<1 || a.size>Limit ||
                !Regex.IsMatch(a.digest??"", @"\Asha256:[0-9a-f]{64}\z"))throw Invalid();
            found=new Package{Tag=r.tag_name,Hash=a.digest.Substring(7),Size=a.size};
        }
        if(found==null)throw Invalid();
        return found;
    }
    internal static Package Latest(Version current){
        return Parse(Launcher.Fetch(Api,10000),current);
    }
    internal static bool AllowedRedirect(Uri uri){
        return uri!=null && uri.IsAbsoluteUri && uri.Scheme=="https" && uri.IsDefaultPort &&
            uri.UserInfo=="" && uri.Host=="release-assets.githubusercontent.com";
    }
    internal static void Download(Package p,string path){
        DownloadAsset(new Uri("https://github.com/"+Repo+"/releases/download/"+p.Tag+"/Setup.exe"),p.Size,path);
    }
    internal static void DownloadAsset(Uri uri,long size,string path){
        ServicePointManager.SecurityProtocol=SecurityProtocolType.Tls12;
        var timer=Stopwatch.StartNew();
        for(int hop=0;hop<=1;hop++){
            var req=(HttpWebRequest)WebRequest.Create(uri);
            req.UserAgent="VI-Smart-Launcher";
            req.AllowAutoRedirect=false;
            req.Timeout=15000;
            req.ReadWriteTimeout=15000;
            using(var res=(HttpWebResponse)req.GetResponse()){
                if(hop==0 && (res.StatusCode==HttpStatusCode.Redirect ||
                    res.StatusCode==HttpStatusCode.SeeOther || res.StatusCode==HttpStatusCode.TemporaryRedirect)){
                    if(!Uri.TryCreate(res.Headers["Location"],UriKind.Absolute,out uri) || !AllowedRedirect(uri))throw Invalid();
                    continue;
                }
                if(res.StatusCode!=HttpStatusCode.OK || (res.ContentLength>=0 && res.ContentLength!=size))throw Invalid();
                using(var input=res.GetResponseStream())
                using(var output=new FileStream(path,FileMode.CreateNew,FileAccess.Write,FileShare.None)){
                    byte[] buf=new byte[32768];
                    int count;
                    while((count=input.Read(buf,0,buf.Length))>0){
                        if(timer.ElapsedMilliseconds>60000)throw new InvalidOperationException("timeout");
                        if(output.Length+count>size)throw Invalid();
                        output.Write(buf,0,count);
                    }
                    if(output.Length!=size)throw Invalid();
                }
                return;
            }
        }
        throw Invalid();
    }
    internal static void Verify(Package p,FileStream file){
        if(file.Length!=p.Size || Device.Digest(file)!=p.Hash ||
            FileVersionInfo.GetVersionInfo(file.Name).FileVersion!=p.Tag.Substring(1)+".0")throw Invalid();
    }
    [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)]
    static extern SafeFileHandle CreateFile(string path,uint access,uint share,IntPtr security,
        uint disposition,uint attributes,IntPtr template);
    internal static void MarkInternet(string path){
        // .NET Framework path validation rejects NTFS alternate stream paths.
        using(var handle=CreateFile(path+":Zone.Identifier",0x40000000,0,IntPtr.Zero,2,0,IntPtr.Zero)){
            if(handle.IsInvalid)throw new IOException("Cannot mark the download.");
            using(var output=new FileStream(handle,FileAccess.Write)){
                var zone=System.Text.Encoding.ASCII.GetBytes("[ZoneTransfer]\r\nZoneId=3\r\n");
                output.Write(zone,0,zone.Length);
            }
        }
    }
    internal static void Install(Version current,string expected,string root){
        var p=Latest(current);
        if(p==null || expected!=p.Tag+"|"+p.Hash)throw Invalid();
        var dir=Path.Combine(root,"Updates",Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(dir);
        var path=Path.Combine(dir,"Setup.exe");
        try {
            Download(p,path);
            // Preserve Windows Internet-zone warnings for the downloaded installer.
            MarkInternet(path);
            using(var file=new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.Read)){
                Verify(p,file);
                var start=new ProcessStartInfo(path){UseShellExecute=true,WorkingDirectory=dir};
                using(var process=Process.Start(start)){
                    if(process==null)throw Invalid();
                }
            }
        }catch{
            try{File.Delete(path);Directory.Delete(dir);}catch(IOException){}
            throw;
        }
    }
}
}
