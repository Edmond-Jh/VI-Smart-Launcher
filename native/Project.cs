using System;
using System.IO;
using System.IO.Compression;
using System.Linq;

namespace VI {
internal static partial class Launcher {
    // The catalog never supplies executable paths, package URLs, or checksums.
    internal const string ProjectLabel="VODKA v0.8.1";
    internal const string ProjectHash="e19ab28e4c6035aedc94e34177e5b3942f42fd02e014e3c7add87a5321c63d20";
    const string EngineHash="f48d913f99a127c7f398f8f8f375a77fc6ed1d9192754c05b188052cdefda0a5";
    const string ArchiveHash="e12bd35aa927ef22825e6ae130b85f83de66baf06bf6e869c755f0d3662de040";
    const string ArchiveUrl="https://github.com/skuza-oss/vodka/releases/download/v0.8.1/vodka-win64.zip";
    const string LauncherFile="vodka-launcher.exe";
    const int ArchiveSize=24866132;
    static void CheckProjectFile(string path,string hash){
        if(!Local(path))throw new InvalidOperationException("missing");
        using(var file=File.OpenRead(path))
            if(Device.Digest(file)!=hash)throw new InvalidOperationException("changed");
    }
    static void VerifyProject(string dir){
        CheckProjectFile(Path.Combine(dir,LauncherFile),ProjectHash);
        CheckProjectFile(Path.Combine(dir,"vodka.exe"),EngineHash);
    }
    internal static void ExtractPackage(Stream source,string dir){
        string prefix=Path.GetFullPath(dir)+Path.DirectorySeparatorChar;
        using(var zip=new ZipArchive(source,ZipArchiveMode.Read,true)){
            long total=0;
            if(zip.Entries.Count>500)throw new InvalidDataException();
            foreach(var entry in zip.Entries){
                var name=entry.FullName;
                if(name.Contains(":")||name.Contains("\\")||name.StartsWith("/")||
                    name.Split('/').Any(s=>s==".."||s=="."||s.EndsWith(".")||s.EndsWith(" ")))
                    throw new InvalidDataException();
                string path=Path.GetFullPath(Path.Combine(dir,name));
                if(!path.StartsWith(prefix,StringComparison.OrdinalIgnoreCase)||entry.Length>100000000-total)
                    throw new InvalidDataException();
                if(entry.Name=="")continue;
                total+=entry.Length;
                Directory.CreateDirectory(Path.GetDirectoryName(path));
                using(var input=entry.Open())
                using(var output=new FileStream(path,FileMode.CreateNew,FileAccess.Write,FileShare.None)){
                    byte[] buffer=new byte[65536];
                    int n;
                    while((n=input.Read(buffer,0,buffer.Length))>0){
                        if(output.Length+n>entry.Length)throw new InvalidDataException();
                        output.Write(buffer,0,n);
                    }
                    if(output.Length!=entry.Length)throw new InvalidDataException();
                }
                if(path.EndsWith(".exe",StringComparison.OrdinalIgnoreCase))Updater.MarkInternet(path);
            }
        }
    }
    internal static object InstallProject(string root,Action<Uri,long,string> download){
        var parent=Path.Combine(root,"Projects");
        Directory.CreateDirectory(parent);
        for(var d=new DirectoryInfo(parent);d!=null;d=d.Parent)
            if((d.Attributes&FileAttributes.ReparsePoint)!=0)throw new InvalidOperationException("local");
        string dest=Path.Combine(parent,"vodka-0.8.1");
        if(!Directory.Exists(dest)){
            var stage=Path.Combine(parent,Guid.NewGuid().ToString("N"));
            var archive=stage+".zip";
            try{
                download(new Uri(ArchiveUrl),ArchiveSize,archive);
                using(var file=File.OpenRead(archive)){
                    if(file.Length!=ArchiveSize||Device.Digest(file)!=ArchiveHash)
                        throw new InvalidOperationException("package-invalid");
                    file.Position=0;
                    Directory.CreateDirectory(stage);
                    ExtractPackage(file,stage);
                }
                VerifyProject(stage);
                Directory.Move(stage,dest);
            }finally{
                if(File.Exists(archive))File.Delete(archive);
                if(Directory.Exists(stage))Directory.Delete(stage,true);
            }
        }
        VerifyProject(dest);
        string target=Path.Combine(dest,LauncherFile);
        return Library(rows=>{
            var row=rows.Find(x=>String.Equals(x.path,target,StringComparison.OrdinalIgnoreCase));
            if(row==null){
                row=CreateEntry(new Pinned{path=target,hash=ProjectHash});
                row.name=ProjectLabel;
                rows.Add(row);
            }
            row.hash=ProjectHash;
        });
    }
}
}
