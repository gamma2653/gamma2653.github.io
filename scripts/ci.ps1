<#
  Runs this repository's CI on this computer, and signs the commit when it passes.

    ./scripts/ci.ps1                 # every job in ci.json on HEAD; signs HEAD when all of them pass
    ./scripts/ci.ps1 tests lint      # only these jobs; never signs
    ./scripts/ci.ps1 -NoSign         # every job, without signing
    ./scripts/ci.ps1 -Verify         # is HEAD signed? exit code 0 or 1 (-Rev for another commit)
    ./scripts/ci.ps1 -List           # the jobs
    ./scripts/ci.ps1 -Cpus 4         # use at most 4 processors (default: all but two)

  The signature is a line in the commit message:

    CI-Passed: <the id of the commit's tree>

  A tree id is git's hash of every file in the commit, ci.json and this script included, so the
  line stops matching as soon as anything changes. It is a plain hash: it says which files passed,
  and it does not prove who ran them. Check it anywhere with git alone:

    git log -1 --format=%B | grep -x "CI-Passed: $(git rev-parse 'HEAD^{tree}')"

  A HEAD that was not pushed yet is amended. One that was gets an empty commit on top, with the same
  tree and the line in its message, so nobody has to force-push.

  What runs is the commit, not the work tree: uncommitted changes are neither tested nor signed.
  Linux jobs run in Docker, on a copy, and see no other file or credential of this computer. Windows
  jobs run directly on it, in a temporary clone, without the environment variables that look like
  credentials. That is less of a wall: do not run them on code you would not run yourself.

  ci.json:
    { "jobs": [ {
        "name": "tests",
        "on": "linux",                        # linux | windows
        "image": "python:3.13",               # linux: an image with git and bash, or
        "dockerfile": "ci/Dockerfile",        #        a Dockerfile (built without the repository's files)
        "run": [ "pip install .", "pytest" ], # lines of one script (bash, or pwsh on windows, where each line
                                              # must be whole in itself); stops at the first line that fails
        "env": { "A": "b" },                  # optional
        "timeoutMinutes": 60                  # optional, default 40
    } ] }
  Every job gets CI=true and CI_BASE, the commit the change started from. pip, poetry, npm
  and uv keep their downloads between the runs of one repository, apart from your own: in a Docker
  volume (/cache in the job) and in %LOCALAPPDATA%\local-ci.

  All jobs together stay on the first -Cpus processors, and Windows jobs run below normal priority, so
  the computer can be used meanwhile.

  The same file is in every repository HERA works on. The original is scripts/ci.ps1 in
  gamma2653/HERA: change it there. Exit codes: 0 passed, 1 failed, 2 could not run.
#>
[CmdletBinding()]
param(
    [Parameter(Position = 0, ValueFromRemainingArguments)][string[]]$Job,
    [string]$Rev = 'HEAD',
    [switch]$NoSign,
    [switch]$Verify,
    [switch]$List,
    [ValidateRange(1, 16)][int]$Parallel = 3,
    [ValidateRange(1, 64)][int]$Cpus = [Math]::Max(1, [Environment]::ProcessorCount - 2),
    # For a program that runs this: the repository to read (a git folder will do), the branch the change goes to, the
    # commit whose ci.json counts (it must be the same in the tested commit), and where to leave the result.
    [string]$Repo,
    [string]$Base,
    [string]$ConfigRev,
    [string]$ResultFile
)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
$SecretNames = '^(AWS_|GH_|GITHUB_|ANTHROPIC_|NTFY_|HERA_)|TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIAL|API_?KEY|PRIVATE_?KEY'
if (-not $Repo) { $Repo = Split-Path $PSScriptRoot -Parent }

function Stop-Ci([string]$Why) {
    if ($ResultFile) { [ordered]@{ status = 'error'; reason = $Why; jobs = @() } | ConvertTo-Json | Set-Content -LiteralPath $ResultFile }
    Write-Host "CI could not run: $Why" -ForegroundColor Red
    exit 2
}
function Invoke-Git([string[]]$Arguments, [string]$In = $Repo, [switch]$Try) {
    $out = & git -C $In @Arguments 2>&1
    if ($LASTEXITCODE) { if ($Try) { return $null }; Stop-Ci "git $($Arguments[0]) failed: $out" }
    ($out | Where-Object { $_ -isnot [Management.Automation.ErrorRecord] }) -join "`n"
}
function Test-Signed([string]$Commit, [string]$Tree) {
    @((Invoke-Git log, -1, '--format=%B', $Commit) -split "`n" | Where-Object { $_.TrimEnd() -ceq "CI-Passed: $Tree" }).Count -gt 0
}

$commit = Invoke-Git rev-parse, --verify, --quiet, "$Rev^{commit}" -Try
if (-not $commit) { Stop-Ci "there is no commit '$Rev'" }
$tree = Invoke-Git rev-parse, "$commit^{tree}"
$short = $commit.Substring(0, 7)

if ($Verify) {
    if (Test-Signed $commit $tree) { Write-Host "$short is signed: its files passed CI." -ForegroundColor Green; exit 0 }
    Write-Host "$short is not signed: its message has no 'CI-Passed: $tree'." -ForegroundColor Red
    exit 1
}

# The jobs, as committed.
$text = Invoke-Git show, "$($ConfigRev ? $ConfigRev : $commit):ci.json" -Try
if (-not $text) { Stop-Ci 'the commit has no ci.json' }
if ($ConfigRev -and (Invoke-Git rev-parse, "${ConfigRev}:ci.json") -ne (Invoke-Git rev-parse, "${commit}:ci.json" -Try)) { Stop-Ci "the commit changes ci.json, so a person has to run its CI" }
try { $all = @(($text | ConvertFrom-Json).jobs) } catch { Stop-Ci "ci.json is not valid: $($_.Exception.Message)" }
if (-not $all) { Stop-Ci 'ci.json names no jobs' }
foreach ($j in $all) {
    if ("$($j.name)" -notmatch '^[a-z0-9][a-z0-9.-]*\z') { Stop-Ci "ci.json: '$($j.name)' is not a job name (small letters, digits, dots and dashes)" }
    if ($j.on -notin 'linux', 'windows') { Stop-Ci "ci.json: job $($j.name): 'on' must be linux or windows" }
    if (-not $j.run) { Stop-Ci "ci.json: job $($j.name) runs nothing" }
    if ($j.on -eq 'linux' -and [bool]$j.image -eq [bool]$j.dockerfile) { Stop-Ci "ci.json: job $($j.name) needs an image or a dockerfile" }
}
if (@($all.name | Select-Object -Unique).Count -ne $all.Count) { Stop-Ci 'ci.json: two jobs have the same name' }
if ($List) { $all | ForEach-Object { Write-Host "$($_.name) ($($_.on))" }; exit 0 }
$Job = @($Job | Where-Object { $_ })
if ($unknown = @($Job | Where-Object { $_ -notin $all.name })) { Stop-Ci "there is no job '$($unknown -join "', '")' in ci.json. There are: $($all.name -join ', ')" }
$todo = @($Job ? ($all | Where-Object { $_.name -in $Job }) : $all)
if (($todo.on -contains 'windows') -and -not $IsWindows) { Stop-Ci 'some of the jobs need Windows' }
if ($todo.on -contains 'linux') {
    & docker version --format '{{.Server.Version}}' *> $null
    if ($LASTEXITCODE) { Stop-Ci 'Docker is not running' }
}

# Where the change started: the common ancestor with the branch it goes to, or the commit before on that branch itself.
if (-not $Base) {
    $Base = Invoke-Git rev-parse, --abbrev-ref, origin/HEAD -Try
    if (-not $Base -or $Base -eq 'origin/HEAD') { $Base = @('origin/main', 'origin/master' | Where-Object { Invoke-Git rev-parse, --verify, --quiet, $_ -Try })[0] }
}
$from = $Base ? (Invoke-Git merge-base, $commit, $Base -Try) : $null
if (-not $from -or $from -eq $commit) { $from = Invoke-Git rev-parse, --verify, --quiet, "$commit^" -Try }
if (-not $from) { $from = $commit }

$temp = Join-Path ([IO.Path]::GetTempPath()) "ci-$([guid]::NewGuid().ToString('N').Substring(0, 10))"
$running = [Collections.Generic.List[object]]::new()
$results = [Collections.Generic.List[object]]::new()
try {
    # One clean copy with the history and nothing of this clone's settings; every job works on a clone of it.
    $src = Join-Path $temp 'src'
    New-Item -ItemType Directory -Force $src | Out-Null
    [void](Invoke-Git init, --quiet, --initial-branch=ci $src)
    [void](Invoke-Git fetch, --quiet, --no-tags, ([IO.Path]::GetFullPath($Repo)), $commit, $from $src)
    [void](Invoke-Git update-ref, refs/heads/ci, $commit $src)
    [void](Invoke-Git update-ref, refs/heads/ci-base, $from $src)

    # Images from a Dockerfile are named after its text, so an unchanged one is not built again.
    $images = @{}
    foreach ($file in @($todo.dockerfile | Where-Object { $_ } | Select-Object -Unique)) {
        $body = Invoke-Git show, "${commit}:$file" -Try
        if (-not $body) { Stop-Ci "there is no $file in the commit" }
        $hash = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData([Text.Encoding]::UTF8.GetBytes($body))).ToLower().Substring(0, 16)
        $images[$file] = "local-ci:$hash"
        & docker image inspect $images[$file] *> $null
        if ($LASTEXITCODE) {
            Write-Host "Building the image of $file ..."
            $context = Join-Path $temp "image-$hash"
            New-Item -ItemType Directory $context | Out-Null
            [IO.File]::WriteAllText((Join-Path $context 'Dockerfile'), "$body`n")
            $built = & docker build --quiet --tag $images[$file] $context 2>&1
            if ($LASTEXITCODE) { Stop-Ci "the image of $file could not be built: $($built | Select-Object -Last 15 | Out-String)" }
        }
    }
    # The cache is this repository's own, whatever the clone is called.
    $origin = Invoke-Git config, --get, remote.origin.url -Try
    $cache = 'local-ci-' + ((($origin ? $origin : $Repo) -replace '\.git/?$' -split '[\\/:]' | Where-Object { $_ } | Select-Object -Last 2) -join '-').ToLower() -replace '[^a-z0-9_.-]', '-'

    if ($todo.on -contains 'linux') { $dockerCpus = [Math]::Max(1, [Math]::Min($Cpus, [int](& docker info --format '{{.NCPU}}'))) }

    function Start-CiJob($Def) {
        $at = Join-Path $temp $Def.name
        New-Item -ItemType Directory $at | Out-Null
        $vars = [ordered]@{ CI = 'true'; CI_BASE = $from; POETRY_VIRTUALENVS_IN_PROJECT = 'true'; PIP_DISABLE_PIP_VERSION_CHECK = '1' }
        $keep = $Def.on -eq 'linux' ? '/cache' : (Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'local-ci' $cache)
        $vars.PIP_CACHE_DIR = "$keep/pip"; $vars.POETRY_CACHE_DIR = "$keep/poetry"; $vars.npm_config_cache = "$keep/npm"; $vars.UV_CACHE_DIR = "$keep/uv"
        if ($Def.on -eq 'linux') { $vars.PIP_ROOT_USER_ACTION = 'ignore' }
        if ($Def.env) { foreach ($p in $Def.env.PSObject.Properties) { $vars[$p.Name] = [string]$p.Value } }
        $run = [pscustomobject]@{ def = $Def; out = (Join-Path $at 'out.txt'); err = (Join-Path $at 'err.txt'); clock = [Diagnostics.Stopwatch]::StartNew(); container = $null; process = $null }
        $start = @{ PassThru = $true; RedirectStandardOutput = $run.out; RedirectStandardError = $run.err; WorkingDirectory = $at }
        if ($IsWindows) { $start.WindowStyle = 'Hidden' }
        if ($Def.on -eq 'linux') {
            $lines = @('set -euo pipefail', 'exec 2>&1', 'git config --global --add safe.directory "*"', 'git clone --quiet /ci/src /work', 'cd /work') + @($Def.run)
            [IO.File]::WriteAllText((Join-Path $at 'job.sh'), ($lines -join "`n") + "`n")
            $run.container = "$(Split-Path $temp -Leaf)-$($Def.name)"
            $list = @('run', '--rm', '--init', '--name', $run.container, '--security-opt', 'no-new-privileges', '--memory', '8g', '--cpuset-cpus', "0-$($dockerCpus - 1)", '--pids-limit', '4096', '--shm-size', '1g',
                '--volume', "`"${temp}:/ci:ro`"", '--volume', "${cache}:/cache")
            foreach ($k in $vars.Keys) { $list += '--env', "`"$k=$($vars[$k] -replace '"', '\"')`"" }
            $list += '--entrypoint', 'bash', ($Def.image ? $Def.image : $images[$Def.dockerfile]), "/ci/$($Def.name)/job.sh"
            $run.process = Start-Process docker -ArgumentList $list @start
        } else {
            $work = Join-Path $at 'work'
            [void](Invoke-Git clone, --quiet, $src, $work $temp)
            # A native command that fails ends the script, as in bash. Checked line by line and not with
            # $PSNativeCommandUseErrorActionPreference, which would change how the code under test runs.
            $body = foreach ($line in @($Def.run)) { '$global:LASTEXITCODE = 0'; $line; "if (`$LASTEXITCODE) { Write-Host 'exit code' `$LASTEXITCODE 'from:' '$($line -replace "'", "''")'; exit 1 }" }
            $lines = @('$ErrorActionPreference = ''Stop''', '$PSStyle.OutputRendering = ''PlainText''', "Set-Location -LiteralPath '$($work -replace "'", "''")'") + @($body)
            [IO.File]::WriteAllText((Join-Path $at 'job.ps1'), ($lines -join "`n") + "`n")
            foreach ($name in @([Environment]::GetEnvironmentVariables().Keys)) { if ($name -match $SecretNames -and -not $vars.Contains($name)) { $vars[$name] = $null } }
            $run.process = Start-Process pwsh -ArgumentList '-NoProfile', '-NonInteractive', '-File', "`"$(Join-Path $at 'job.ps1')`"" -Environment ([hashtable]$vars) @start
            # What the job starts inherits both.
            try {
                $run.process.PriorityClass = 'BelowNormal'
                if ($Cpus -lt [Environment]::ProcessorCount) { $run.process.ProcessorAffinity = [IntPtr]([long][Math]::Pow(2, $Cpus) - 1) }
            } catch { }      # it has ended already
        }
        [void]$run.process.Handle      # keeps the exit code readable after it ends
        $run
    }
    function Stop-CiJob($Run) {
        if ($Run.container) { & docker rm --force $Run.container *> $null }
        try { $Run.process.Kill($true) } catch { }
    }

    Write-Host "CI of $short`: $($todo.name -join ', ')"
    $queue = [Collections.Generic.Queue[object]]::new([object[]]$todo)
    while ($queue.Count -or $running.Count) {
        while ($queue.Count -and $running.Count -lt $Parallel) { $running.Add((Start-CiJob $queue.Dequeue())) }
        Start-Sleep -Milliseconds 300
        foreach ($r in @($running)) {
            $limit = $r.def.timeoutMinutes ? [double]$r.def.timeoutMinutes : 40
            $late = -not $r.process.HasExited -and $r.clock.Elapsed.TotalMinutes -gt $limit
            if ($late) { Stop-CiJob $r } elseif (-not $r.process.HasExited) { continue }
            $r.process.WaitForExit()
            [void]$running.Remove($r)
            $ok = -not $late -and $r.process.ExitCode -eq 0
            $said = (@($r.out, $r.err) | ForEach-Object { Get-Content -LiteralPath $_ -Raw -ErrorAction SilentlyContinue } | Where-Object { $_ }) -join "`n"
            if ($late) { $said += "`nstopped after $limit minutes" }
            $seconds = [int]$r.clock.Elapsed.TotalSeconds
            # 125: docker itself failed, which says nothing about the commit.
            $status = $ok ? 'passed' : ($r.container -and -not $late -and $r.process.ExitCode -eq 125 ? 'error' : 'failed')
            $results.Add([pscustomobject]@{ name = $r.def.name; status = $status; seconds = $seconds; output = $said })
            Write-Host "  $($ok ? 'passed' : $status)  $($r.def.name)  ($seconds s)" -ForegroundColor ($ok ? 'Green' : 'Red')
        }
    }
} finally {
    foreach ($r in $running) { Stop-CiJob $r }
    Remove-Item -LiteralPath $temp -Recurse -Force -ErrorAction SilentlyContinue
}

$bad = @($results | Where-Object { $_.status -ne 'passed' })
$status = -not $bad ? 'passed' : ($bad.status -contains 'failed' ? 'failed' : 'error')
if ($ResultFile) {
    $tail = { param([string]$t) $t = $t.Trim(); $t.Length -gt 4000 ? '[...] ' + $t.Substring($t.Length - 4000) : $t }
    [ordered]@{ status = $status; commit = $commit; tree = $tree; complete = -not $Job
        reason = $bad ? "$($bad.name -join ', ') did not pass" : $null
        jobs = @($results | ForEach-Object { [ordered]@{ name = $_.name; status = $_.status; seconds = $_.seconds; output = $_.status -eq 'passed' ? '' : (& $tail $_.output) } }) } |
        ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $ResultFile
}
if ($bad) {
    foreach ($b in $bad) { Write-Host "`n----- $($b.name) -----" -ForegroundColor Red; Write-Host (($b.output -split "`n" | Select-Object -Last 60) -join "`n") }
    Write-Host "`nCI did not pass: $($bad.name -join ', '). Not signed." -ForegroundColor Red
    exit ($status -eq 'error' ? 2 : 1)
}
if ($Job) { Write-Host 'Passed. Not signed: that takes every job.'; exit 0 }
if ($NoSign) { Write-Host 'Passed. Not signed, as asked.'; exit 0 }
if (Test-Signed $commit $tree) { Write-Host 'Passed. It was signed already.' -ForegroundColor Green; exit 0 }
if ((Invoke-Git rev-parse, HEAD) -ne $commit) { Write-Host "Passed. Not signed: only HEAD can be, and $short is not HEAD (any more)."; exit 0 }

# --only leaves staged changes out of the commit.
$sign = '-c', 'trailer.ci-passed.key=CI-Passed', '-c', 'trailer.ci-passed.ifexists=replace', 'commit', '--quiet', '--only', '--trailer', "CI-Passed: $tree"
if (Invoke-Git branch, --remotes, --contains, $commit) {
    [void](Invoke-Git ($sign + '--allow-empty', '--message', "CI passed for $short"))
    Write-Host "Passed. $short was pushed already, so an empty commit on top of it carries the signature. Push it too." -ForegroundColor Green
} else {
    [void](Invoke-Git ($sign + '--amend', '--no-edit'))
    Write-Host "Passed. Signed: HEAD is now $(Invoke-Git rev-parse, --short, HEAD)." -ForegroundColor Green
}
if (-not (Test-Signed 'HEAD' $tree)) { Stop-Ci 'the signature did not end up in the commit message' }
exit 0
