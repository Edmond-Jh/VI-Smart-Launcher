using System;
using System.IO;
using System.Reflection;
using System.Drawing;
using System.Diagnostics;
using System.Security.Cryptography;
using System.Windows.Forms;
using System.Linq;
using System.Runtime.InteropServices;
[assembly:AssemblyTitle("VI Smart Launcher Setup")]

static class Setup {
    const string Title="VI Smart Launcher";
    const string Exe="VI-Smart-Launcher.exe";
    [DllImport("user32.dll")]static extern bool SetProcessDPIAware();
    static byte[] Check(string path){using(var s=File.OpenRead(path))using(var sha=SHA256.Create())return sha.ComputeHash(s);}
    static void WriteApp(string dir){
        Directory.CreateDirectory(dir);
        string dest=Path.Combine(dir,Exe);
        if((File.GetAttributes(dir)&FileAttributes.ReparsePoint)!=0)throw new IOException("Please use a regular folder.");
        string stage=Path.Combine(dir,Guid.NewGuid().ToString("N")+".tmp");
        try{
            byte[] expected;
            using(var src=Assembly.GetExecutingAssembly().GetManifestResourceStream(Exe)){
                using(var sha=SHA256.Create())expected=sha.ComputeHash(src);
                src.Position=0;
                using(var f=new FileStream(stage,FileMode.CreateNew,FileAccess.Write,FileShare.None)){src.CopyTo(f);f.Flush(true);}
            }
            if(!expected.SequenceEqual(Check(stage)))throw new IOException("Copy verification failed.");
            if(!File.Exists(dest))File.Move(stage,dest);
            else if(!expected.SequenceEqual(Check(dest))){
                if((File.GetAttributes(dest)&FileAttributes.ReparsePoint)!=0)throw new IOException("Invalid target.");
                string backup=Path.Combine(dir,"VI-Smart-Launcher.previous-"+Guid.NewGuid().ToString("N").Substring(0,8)+".bak");
                File.Replace(stage,dest,backup);
            }
            if(!Check(dest).SequenceEqual(expected))throw new IOException("File verification failed.");
        }finally{if(File.Exists(stage))File.Delete(stage);}
    }
    [STAThread] static int Main(string[] args){
        if(args.Length==2&&args[0]=="--self-test"){
            try{
                var d=Path.GetFullPath(args[1]);
                if(Directory.Exists(d))return 2;
                WriteApp(d);
                WriteApp(d);
                if(Directory.GetFiles(d,"*.bak").Length!=0)return 3;
                var old=new byte[]{0x56,0x49,0x30,0x31};
                File.WriteAllBytes(Path.Combine(d,Exe),old);
                WriteApp(d);
                var backup=Directory.GetFiles(d,"*.bak").Single();
                return old.SequenceEqual(File.ReadAllBytes(backup))?0:4;
            }catch{return 1;}
        }
        SetProcessDPIAware();Application.EnableVisualStyles();
        var dir=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),Title);
        string dest=Path.Combine(dir,Exe);
        var version=typeof(Setup).Assembly.GetName().Version.ToString(3);
        var form=new Form{Text=Title+" · Setup "+version,ClientSize=new Size(525,273),Font=new Font("Segoe UI",10),StartPosition=FormStartPosition.CenterScreen,MaximizeBox=false,FormBorderStyle=FormBorderStyle.FixedDialog,BackColor=Color.FromArgb(21,20,30),ForeColor=Color.White,Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath),AutoScaleMode=AutoScaleMode.Dpi};
        form.Controls.Add(new Label{Text=Title,Font=new Font("Segoe UI",19,FontStyle.Bold),Location=new Point(24,22),Size=new Size(460,48),ForeColor=Color.FromArgb(255,157,144)});
        form.Controls.Add(new Label{Text="Install the launcher on your desktop. No game files are included.",Location=new Point(26,79),Size=new Size(480,40)});
        form.Controls.Add(new Label{Text=dir,Location=new Point(26,122),Size=new Size(468,52),ForeColor=Color.LightGray});
        var run=new CheckBox{Text="Open after installation",Checked=true,Location=new Point(27,205),Size=new Size(205,36)};
        var install=new Button{Text=File.Exists(dest)?"Repair / Update":"Install",Location=new Point(331,199),Size=new Size(165,45),BackColor=Color.FromArgb(255,148,139),ForeColor=Color.FromArgb(25,18,28),FlatStyle=FlatStyle.Flat};
        install.FlatAppearance.BorderSize=0;
        form.Controls.Add(run);form.Controls.Add(install);
        install.Click+=delegate{
            try{
                if(File.Exists(dest)&&MessageBox.Show("Check the installed copy and replace it if different? The old file will be kept as a backup.",Title,MessageBoxButtons.OKCancel)!=DialogResult.OK)return;
                WriteApp(dir);if(run.Checked)Process.Start(new ProcessStartInfo(dest){UseShellExecute=false,WorkingDirectory=dir});
                else MessageBox.Show("Installed and verified.\n"+dest,Title);
                form.Close();
            }catch(Exception e){MessageBox.Show(e.Message+"\nClose any running copy before updating.",Title,MessageBoxButtons.OK,MessageBoxIcon.Error);}
        };
        Application.Run(form);return 0;
    }
}
