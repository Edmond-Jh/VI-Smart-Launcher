using System;
using System.IO;
using Microsoft.Win32;
using System.Linq;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
using System.Security.Cryptography;

namespace VI {
internal static class Device {
    [StructLayout(LayoutKind.Sequential)]
    struct Memory { public uint Size, Load; public ulong Total,Available,Page,FreePage,Virtual,FreeVirtual,Extra; }
    [DllImport("kernel32.dll")] static extern bool GlobalMemoryStatusEx(ref Memory m);
    [DllImport("kernel32.dll")] static extern bool GetPhysicallyInstalledSystemMemory(out ulong kb);
    static string Read(RegistryKey k,string name) { return Convert.ToString(k.GetValue(name,"")).Trim(); }
    const double GiB=1073741824d;
    public static object Scan() {
        string cpu="Unknown",os="Windows";
        try {
            using(var key=Registry.LocalMachine.OpenSubKey(@"HARDWARE\DESCRIPTION\System\CentralProcessor\0"))
                cpu=System.Text.RegularExpressions.Regex.Replace(Read(key,"ProcessorNameString").Replace("(R)","").Replace("(TM)","").Split('@')[0].Replace(" CPU",""),@"\s+"," ").Trim();
            using(var key=Registry.LocalMachine.OpenSubKey(@"SOFTWARE\Microsoft\Windows NT\CurrentVersion")){
                int build; int.TryParse(Read(key,"CurrentBuildNumber"),out build);
                os=(build>=22000?"Windows 11":"Windows 10")+" "+Read(key,"DisplayVersion")+" · "+build;
            }
        } catch {}
        var mem=new Memory(); mem.Size=(uint)Marshal.SizeOf(mem);
        GlobalMemoryStatusEx(ref mem);
        ulong installed;
        double ram=GetPhysicallyInstalledSystemMemory(out installed)&&installed>0?installed/1048576d:mem.Total/GiB;
        var gpus=new List<Tuple<string,double,string>>();
        try{
            using(var cards=Registry.LocalMachine.OpenSubKey(@"SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}")){
                foreach(string id in cards.GetSubKeyNames().Where(s=>s.Length==4&&s.All(char.IsDigit))){
                    try{
                        using(var key=cards.OpenSubKey(id)){
                            string title=Read(key,"DriverDesc");
                            if(string.IsNullOrEmpty(title)||System.Text.RegularExpressions.Regex.IsMatch(title,@"virtual|remote|indirect|mirror|basic display|parsec",System.Text.RegularExpressions.RegexOptions.IgnoreCase)) continue;
                            object raw=key.GetValue("HardwareInformation.qwMemorySize");
                            long bytes=raw is long?(long)raw:raw is byte[]&&((byte[])raw).Length==8?BitConverter.ToInt64((byte[])raw,0):0;
                            if(bytes<=0||bytes>512*GiB) bytes=0;
                            string driver=Read(key,"DriverVersion");
                            if(!gpus.Any(g=>g.Item1==title))gpus.Add(Tuple.Create(title,bytes/GiB,driver));
                        }
                    }catch{}
                }
            }
        }catch{}
        var disks=new List<object>();
        foreach(var drive in DriveInfo.GetDrives()){
            try{if(drive.DriveType==DriveType.Fixed&&drive.IsReady) disks.Add(new{id=drive.Name.Substring(0,2),free=Math.Round(drive.AvailableFreeSpace/GiB,1),total=Math.Round(drive.TotalSize/GiB,1)});}catch{}
        }
        return new{cpu,threads=Environment.ProcessorCount,ram=Math.Round(ram,1),os,
            gpus=gpus.OrderByDescending(g=>g.Item2).Select(g=>new{name=g.Item1,vram=g.Item2>0?(double?)Math.Round(g.Item2,1):null,driver=g.Item3}).ToArray(),disks};
    }
    public static string Digest(Stream input) {
        using(var sha=SHA256.Create())return BitConverter.ToString(sha.ComputeHash(input)).Replace("-","").ToLowerInvariant();
    }
}

// SQLite ships with Windows 10 and 11. All values are bound parameters.
internal sealed class Store : IDisposable {
    const string Lib="winsqlite3.dll";
    [DllImport(Lib,CharSet=CharSet.Unicode,CallingConvention=CallingConvention.Cdecl)]static extern int sqlite3_open16(string name,out IntPtr db);
    [DllImport(Lib,CallingConvention=CallingConvention.Cdecl)]static extern int sqlite3_close(IntPtr db);
    [DllImport(Lib,CharSet=CharSet.Unicode,CallingConvention=CallingConvention.Cdecl)]static extern int sqlite3_prepare16_v2(IntPtr db,string sql,int len,out IntPtr stmt,IntPtr tail);
    [DllImport(Lib,CharSet=CharSet.Unicode,CallingConvention=CallingConvention.Cdecl)]static extern int sqlite3_bind_text16(IntPtr stmt,int i,string text,int len,IntPtr copy);
    [DllImport(Lib,CallingConvention=CallingConvention.Cdecl)]static extern int sqlite3_step(IntPtr stmt);
    [DllImport(Lib,CallingConvention=CallingConvention.Cdecl)]static extern IntPtr sqlite3_column_text16(IntPtr stmt,int index);
    [DllImport(Lib,CallingConvention=CallingConvention.Cdecl)]static extern int sqlite3_finalize(IntPtr stmt);
    IntPtr db; readonly object gate=new object();
    public Store(string folder) {
        Directory.CreateDirectory(folder);
        Check(sqlite3_open16(Path.Combine(folder,"launcher.sqlite3"),out db));
        Query("CREATE TABLE IF NOT EXISTS state (k TEXT PRIMARY KEY, v TEXT NOT NULL)");
    }
    void Check(int rc){ if(rc!=0) throw new IOException("SQLite "+rc); }
    string Query(string sql,params string[] values){
        lock(gate){
            IntPtr stmt; Check(sqlite3_prepare16_v2(db,sql,-1,out stmt,IntPtr.Zero));
            try{
                for(int i=0;i<values.Length;i++) Check(sqlite3_bind_text16(stmt,i+1,values[i],-1,new IntPtr(-1)));
                int rc=sqlite3_step(stmt);
                if(rc==100) return Marshal.PtrToStringUni(sqlite3_column_text16(stmt,0));
                if(rc!=101) Check(rc);
                return "";
            }finally{sqlite3_finalize(stmt);}
        }
    }
    public string Get(string key){return Query("SELECT v FROM state WHERE k=?",key);}
    public void Set(string key,string value){Query("INSERT OR REPLACE INTO state(k,v) VALUES(?,?)",key,value);}
    public void Dispose(){lock(gate){if(db!=IntPtr.Zero){sqlite3_close(db);db=IntPtr.Zero;}}}
}
}
