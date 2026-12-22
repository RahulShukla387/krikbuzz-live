$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
$mode=Read-Host 'Choose automatic, local or atlas'
if ($mode -notin @('automatic','local','atlas')) {throw 'Unknown mode'}
$env:MONGODB_URI=''
if($mode -ne 'automatic'){
 $inputUri=Read-Host 'Enter the complete MongoDB URI including database name' -AsSecureString
 $env:MONGODB_URI=[Net.NetworkCredential]::new('',$inputUri).Password
 if($env:MONGODB_URI -notmatch '^mongodb(\+srv)?://[^\s"''#]+$'){throw 'Invalid URI. Percent-encode special characters.'}
}
if(!(Test-Path node_modules/mongodb)){throw 'Run npm ci first.'}
if($mode -eq 'automatic'){
 $env:MONGODB_URI='automatic'
}
node scripts/database.js
if($LASTEXITCODE -ne 0){exit 1}
if($mode -eq 'automatic'){$env:MONGODB_URI=''}
if((Read-Host 'Save this selection to .env? Type YES') -cne 'YES'){exit 0}
$file=Join-Path (Get-Location) '.env'
$source=if(Test-Path -LiteralPath $file){[IO.File]::ReadAllText($file)}else{[IO.File]::ReadAllText((Join-Path (Get-Location) '.env.example'))}
$pattern='(?m)^[ \t]*(?:export[ \t]+)?MONGODB_URI[ \t]*=.*$'
$remaining=[regex]::Replace($source,$pattern,'')
[IO.File]::WriteAllText($file,($remaining.TrimEnd()+"`r`nMONGODB_URI="+$env:MONGODB_URI+"`r`n"),[Text.UTF8Encoding]::new($false))
Write-Output 'Database selection saved. Restart the application.'
