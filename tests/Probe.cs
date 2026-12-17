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
    public static int Main(string[] args){
        try{
            string root=Path.GetFullPath(args[0]);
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
