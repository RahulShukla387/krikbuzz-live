$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$root=(Get-Location).Path
$zipPath=Join-Path $root 'Krikbuzz-Live-v2.0.0.zip'
if(Test-Path -LiteralPath $zipPath){throw 'The archive already exists. Preserve it separately before packaging again.'}
$paths=@(git ls-files --cached --others --exclude-standard | Where-Object {
 $_ -match '^(?:[\w-]+\.(md|cmd)|\.env\.example|\.gitignore|\.gitattributes|\.dockerignore|\.prettierrc\.json|package(?:-lock)?\.json|Dockerfile|compose\.yaml|client/index\.html|(?:client/(?:src|public)|server/src|scripts|tests|docs|audit)/[\w./-]+\.(?:jsx?|mjs|ps1|css|svg|webmanifest|md|csv|json))$' -and
 $_ -notmatch '(^|/)(\.git|\.local|node_modules|\.env|dist|coverage|results)(/|$)' -and
 $_ -notmatch '^audit/(deps\.json|load\.json|ramp\.json|TEST_RESULTS\.csv)$|^docs/test-cases\.csv$'
})
foreach($path in $paths){
 $file=Get-Item -LiteralPath $path -Force
 if($file.Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Unexpected symlink'}
 if(Select-String -LiteralPath $path -Pattern 'AIza[\w-]{32,}|sk-[a-zA-Z0-9_-]{30,}|mongodb(\+srv)?://[^\s]+@|BEGIN[ ]PRIVATE[ ]KEY' -Quiet){throw "Review $path before packaging"}
}
$archive=[IO.Compression.ZipFile]::Open($zipPath,[IO.Compression.ZipArchiveMode]::Create)
try{
 foreach($path in $paths){
 [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive,(Join-Path $root $path),('krikbuzz-live/'+$path))
 }
}finally{$archive.Dispose()}
$check=[IO.Compression.ZipFile]::OpenRead($zipPath)
try{
 foreach($required in 'Start.cmd','server/src/main.js','server/src/migrate.js','client/src/password.js','package.json','package-lock.json','.env.example','README.md','docs/TEST_REPORT.md','tests/v2.test.js'){
 if(!$check.GetEntry('krikbuzz-live/'+$required)){throw "Missing $required"}
 }
 $check.Entries|Measure-Object Length -Sum |Select-Object Count,Sum
}finally{$check.Dispose()}
(Get-Item $zipPath).Length
