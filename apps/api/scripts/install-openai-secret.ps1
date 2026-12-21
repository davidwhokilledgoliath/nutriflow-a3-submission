# Enter the project API key only at the masked prompt. Do not run in a transcript.
param([switch]$CheckAccess, [switch]$CheckAndInstall)
$ErrorActionPreference = 'Stop'
$nodeNutri = Get-Command node.exe -ErrorAction SilentlyContinue
if (-not $nodeNutri) { Write-Host 'Node.js não encontrado.'; exit 1 }
$apiNutri = Split-Path -Parent $PSScriptRoot
$wranglerNutri = Join-Path $apiNutri 'node_modules/wrangler/bin/wrangler.js'
$keyNutri = Read-Host -Prompt 'Chave OpenAI do projeto NutriFlow (entrada ocultada)' -AsSecureString
$procNutri = [System.Diagnostics.Process]::new()
$ptrNutri = [IntPtr]::Zero
$bytesNutri = $null
try {
    $ptrNutri = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($keyNutri)
    $valueNutri = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptrNutri).Trim()
    if ($valueNutri -cnotmatch '^sk-[a-zA-Z0-9_-]{20,}$') {
        Write-Host 'Formato de chave não reconhecido; nada foi enviado.'
        exit 1
    }
    $procNutri.StartInfo.FileName = $nodeNutri.Source
    $procNutri.StartInfo.WorkingDirectory = $apiNutri
    $argumentsNutri = if ($CheckAccess -or $CheckAndInstall) {
        @(Join-Path $PSScriptRoot 'check-openai-access.mjs')
        if ($CheckAndInstall) { '--install' }
    } else {
        @($wranglerNutri, 'secret', 'put', 'OPENAI_API_KEY', '--name', 'nutriflow')
    }
    foreach ($argNutri in $argumentsNutri) {
        $procNutri.StartInfo.ArgumentList.Add($argNutri)
    }
    $procNutri.StartInfo.UseShellExecute = $false
    $procNutri.StartInfo.RedirectStandardInput = $true
    $procNutri.StartInfo.RedirectStandardOutput = $true
    $procNutri.StartInfo.RedirectStandardError = $true
    $procNutri.StartInfo.StandardOutputEncoding = [System.Text.Encoding]::UTF8
    $procNutri.StartInfo.StandardErrorEncoding = [System.Text.Encoding]::UTF8
    $procNutri.StartInfo.Environment['WRANGLER_SEND_METRICS'] = 'false'
    $procNutri.StartInfo.Environment['WRANGLER_LOG'] = 'none'
    [void]$procNutri.Start()
    $outNutri = $procNutri.StandardOutput.ReadToEndAsync()
    $errorNutri = $procNutri.StandardError.ReadToEndAsync()
    $bytesNutri = [System.Text.Encoding]::UTF8.GetBytes($valueNutri)
    $valueNutri = $null
    $procNutri.StandardInput.BaseStream.Write($bytesNutri, 0, $bytesNutri.Length)
    $procNutri.StandardInput.BaseStream.Close()
    $procNutri.WaitForExit()
    $linesNutri = $outNutri.GetAwaiter().GetResult()
    $null = $errorNutri.GetAwaiter().GetResult()
    if ($CheckAccess -or $CheckAndInstall) {
        if ($linesNutri) { Write-Host $linesNutri.Trim() }
        if ($procNutri.ExitCode -ne 0) { Write-Host 'O teste não confirmou o acesso à OpenAI.' }
        exit $procNutri.ExitCode
    }
    if ($procNutri.ExitCode -eq 0) { Write-Host 'O segredo OpenAI foi instalado apenas no Worker NutriFlow.' }
    else { Write-Host 'A Cloudflare não confirmou a instalação do segredo. Não partilhes a chave.' }
    exit $procNutri.ExitCode
} catch {
    Write-Host 'Não foi possível instalar o segredo. Não partilhes a chave.'
    exit 1
} finally {
    if ($ptrNutri -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptrNutri) }
    if ($null -ne $bytesNutri) { [Array]::Clear($bytesNutri, 0, $bytesNutri.Length) }
    $keyNutri.Dispose()
    $procNutri.Dispose()
}
