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
            TestUpdate(root,args.Length>1 && args[1]=="--live-update");
            string sample=Path.Combine(root,"Test Game.exe");
            string marker=Path.Combine(root,"launched.txt");
            using(var store=new Store(root)){
                typeof(Launcher).GetField("db",Flags).SetValue(null,store);
                using(var temp=new MemoryStream(new byte[]{97,98,99}))Check(Device.Digest(temp)=="ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
                string invalid=Path.Combine(root,"bad.exe");
                File.WriteAllText(invalid,"not executable");
                Denied("local","RecordFile",invalid,true);
                Call("RecordFile",sample,true);
                Check((bool)Call("Run"));
                for(int i=0;i<60&&!File.Exists(marker);i++)Thread.Sleep(100);
                Check(File.Exists(marker));
                Thread.Sleep(500);
                File.AppendAllText(sample,"changed");
                Denied("changed","Run");
                File.Move(sample,sample+".test");
                Denied("missing","Run");
                Call("Dispatch","remove","");
                Check(store.Get("pinned")=="");
            }
            Console.WriteLine("Native PASS: SHA-256, invalid file, local launch, changed and missing file, unlink");
            return 0;
        }catch(Exception e){Console.Error.WriteLine(e);return 1;}
    }
}
