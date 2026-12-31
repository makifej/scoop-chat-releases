$ErrorActionPreference='Stop'
function Get-Asset($name,$out){ $u = gh api "repos/$env:REPO/releases" --jq "[.[]|select(.draft and .tag_name==`"wintest`")][0].assets[]|select(.name==`"$name`").url"; if(!$u){throw "nincs $name"}; curl.exe -sSfL -H "Authorization: Bearer $env:GH_TOKEN" -H "Accept: application/octet-stream" -o $out $u }
function Install-Store { Get-Asset 'store.appx' "$PWD\store.appx"; $kit=(Get-ChildItem 'C:\Program Files (x86)\Windows Kits\10\bin\10.*\x64\signtool.exe'|Sort-Object FullName|Select-Object -Last 1).FullName
  $c=New-SelfSignedCertificate -Type Custom -Subject $env:STORE_PUBLISHER -KeyUsage DigitalSignature -CertStoreLocation Cert:\CurrentUser\My -TextExtension @('2.5.29.37={text}1.3.6.1.5.5.7.3.3','2.5.29.19={text}')
  Export-Certificate -Cert $c -FilePath c.cer|Out-Null; Import-Certificate c.cer -CertStoreLocation Cert:\LocalMachine\TrustedPeople|Out-Null; Import-Certificate c.cer -CertStoreLocation Cert:\LocalMachine\Root|Out-Null
  & $kit sign /fd SHA256 /sha1 $c.Thumbprint store.appx; if($LASTEXITCODE){throw 'sign'}
  Add-AppxPackage "$PWD\store.appx"; $p=Get-AppxPackage $env:STORE_IDENTITY_NAME; Write-Host "PASS telepítés $($p.PackageFullName) $($p.InstallLocation)"; return $p }
function Set-License($d){ $g=(Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Cryptography').MachineGuid.ToLower(); New-Item -ItemType Directory -Force $d|Out-Null; Set-Content "$d\license.json" ('{"email":"ci@example.invalid","device":"win-'+$g+'","at":1}') }
