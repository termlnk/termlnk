/**
 * Copyright 2026-present Termlnk
 *
 * Licensed under the PolyForm Noncommercial License 1.0.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     https://polyformproject.org/licenses/noncommercial/1.0.0
 *
 * Use of this software for any commercial purpose is prohibited.
 * The software is provided "AS IS", WITHOUT WARRANTY OR CONDITION OF ANY KIND,
 * either express or implied. See the License for the specific language
 * governing permissions and limitations under the License.
 */

/* eslint-disable no-template-curly-in-string -- shell variable references, not JS template expressions */

import { Buffer } from 'node:buffer';

/**
 * OSC 633 (VS Code Shell Integration Protocol) scripts, shared by the local PTY
 * (pty/shell-integration.ts) and buildSshBootstrapCommand().
 *
 * Design rules:
 * - The load guard is a plain shell variable, never exported, so a nested
 *   shell that sources the script gets its own hooks.
 * - OSC 633;A is printed from precmd; only OSC 633;B is embedded in PS1, as a
 *   literal escape. No `$(...)` in prompts: it forks on every prompt and is
 *   printed verbatim in zsh without `prompt_subst`. B is re-appended whenever
 *   a theme rebuilds PS1.
 * - Command lines in OSC 633;E are escaped per the VS Code spec (`\`, `;`,
 *   whitespace as `\xNN`) and stripped of other control bytes, so a command
 *   containing BEL/ESC cannot terminate or forge a sequence.
 * - bash: preexec comes from PS0 (bash >= 4.4), which fires exactly once per
 *   executed line and never for PROMPT_COMMAND entries. Older bash falls back
 *   to a DEBUG trap armed by the last PROMPT_COMMAND entry.
 */

/** Custom ZDOTDIR .zshenv that restores user's ZDOTDIR and loads integration via one-time precmd hook. */
export function getZshEnvBootstrap(): string {
  return [
    '# Termlnk Terminal - Shell Integration Bootstrap',
    '# Save our custom ZDOTDIR path for later use',
    '__termlnk_si_dir="${ZDOTDIR}"',
    '',
    '# Restore user\'s original ZDOTDIR immediately so .zprofile, .zshrc, .zlogin',
    '# are sourced from the correct location',
    'if [[ -n "${TERMLNK_ORIGINAL_ZDOTDIR}" ]]; then',
    '  ZDOTDIR="${TERMLNK_ORIGINAL_ZDOTDIR}"',
    'else',
    '  ZDOTDIR="${HOME}"',
    'fi',
    'unset TERMLNK_ORIGINAL_ZDOTDIR',
    '',
    '# Source user\'s .zshenv if it exists',
    '[[ -f "${ZDOTDIR}/.zshenv" ]] && source "${ZDOTDIR}/.zshenv"',
    '',
    '# Register a one-time precmd hook to load integration after all rc files are processed.',
    '# This ensures PS1 is already set by the user\'s .zshrc before we wrap it.',
    'autoload -Uz add-zsh-hook',
    '__termlnk_si_init() {',
    '  add-zsh-hook -d precmd __termlnk_si_init',
    '  unfunction __termlnk_si_init 2>/dev/null',
    '  source "${__termlnk_si_dir}/integration.zsh" 2>/dev/null',
    '  unset __termlnk_si_dir',
    '}',
    'add-zsh-hook precmd __termlnk_si_init',
    '',
  ].join('\n');
}

export function getZshIntegrationScript(): string {
  return [
    '# Termlnk Terminal - Zsh Shell Integration (OSC 633)',
    '[[ -o interactive ]] || return 0',
    '(( ${+__termlnk_si_loaded} )) && return 0',
    'typeset -g __termlnk_si_loaded=1',
    '',
    // Cache remote env once so precmd does not fork on every prompt.
    // `. /etc/os-release` runs in a subshell — it does not leak vars.
    '__termlnk_os="$(uname -s 2>/dev/null)"',
    '__termlnk_shell="zsh"',
    'if [ -r /etc/os-release ]; then',
    "  __termlnk_distro=\"$(. /etc/os-release 2>/dev/null && printf '%s' \"$ID\")\"",
    'else',
    '  __termlnk_distro=""',
    'fi',
    '',
    'typeset -gi __termlnk_executing=0',
    '',
    '# OSC 633;E payload per the VS Code spec; result in $REPLY (no subshell).',
    '__termlnk_escape() {',
    '  emulate -L zsh',
    "  local v=$1 bs='\\'",
    '  v=${v//$bs/$bs$bs}',
    "  v=${v//;/'\\x3b'}",
    "  v=${v// /'\\x20'}",
    "  v=${v//$'\\n'/'\\x0a'}",
    "  v=${v//$'\\t'/'\\x09'}",
    '  REPLY=${v//[[:cntrl:]]/}',
    '}',
    '',
    '__termlnk_preexec() {',
    '  emulate -L zsh',
    '  __termlnk_escape "$1"',
    "  print -rn -- $'\\e]633;C\\a\\e]633;E;'\"$REPLY\"$'\\a'",
    '  __termlnk_executing=1',
    '}',
    '',
    '__termlnk_precmd() {',
    '  local -i s=$?',
    '  emulate -L zsh',
    '  # D only closes a command that actually ran (not the first prompt or an empty Enter).',
    '  if (( __termlnk_executing )); then',
    "    print -rn -- $'\\e]633;D;'\"$s\"$'\\a'",
    '    __termlnk_executing=0',
    '  fi',
    "  print -rn -- $'\\e]633;P;Cwd='\"${PWD//[[:cntrl:]]/}\"$'\\a\\e]633;P;RemoteOS='\"$__termlnk_os\"$'\\a\\e]633;P;RemoteShell='\"$__termlnk_shell\"$'\\a\\e]633;P;RemoteDistro='\"$__termlnk_distro\"$'\\a\\e]633;A\\a'",
    '  # Themes (p10k, ...) may rebuild PS1 each prompt; re-append B when it is gone.',
    "  if [[ -o prompt_percent && $PS1 != *$'\\e]633;B'* ]]; then",
    '    [[ $PS1 == *[^%]% || $PS1 == % ]] && PS1=$PS1%',
    "    PS1=$PS1$'%{\\e]633;B\\a%}'",
    '  fi',
    '}',
    '',
    'autoload -Uz add-zsh-hook',
    'add-zsh-hook preexec __termlnk_preexec',
    'add-zsh-hook precmd __termlnk_precmd',
    '',
    // `# <query>` → OSC 633;Q;<base64> via an accept-line wrapper, registered on the
    // first prompt so it runs after plugins like zsh-autosuggestions.
    // BUFFER is not cleared: the host later writes `\x15<command>` and Ctrl+U replaces it.
    // `__termlnk_nl_waiting` blocks duplicate dispatch; it resets after 30 s, on the
    // next precmd, or when the user types.
    '__termlnk_nl_emit() {',
    '  local q="$1"',
    '  if (( $+commands[base64] )); then',
    '    local enc',
    "    enc=$(printf '%s' \"$q\" | base64 | tr -d '\\n')",
    "    printf '\\e]633;Q;%s\\a' \"$enc\"",
    '  fi',
    '}',
    '',
    '# Load $EPOCHSECONDS (used for the 30 s waiting timeout). zmodload is',
    '# idempotent, so re-running the integration is harmless.',
    'zmodload -F zsh/datetime p:EPOCHSECONDS 2>/dev/null',
    'typeset -gi __termlnk_nl_waiting=0',
    'typeset -gi __termlnk_nl_waiting_ts=0',
    'typeset -gi __termlnk_nl_waiting_cur=0',
    'typeset -g  __termlnk_nl_waiting_buf=""',
    '__termlnk_nl_reset_waiting() { __termlnk_nl_waiting=0; }',
    'add-zsh-hook precmd __termlnk_nl_reset_waiting',
    '',
    '__termlnk_nl_accept_line() {',
    '  # Decide whether the prior dispatch is still the active one. If the',
    '  # user has typed/deleted (BUFFER changed), moved the cursor (CURSOR',
    '  # changed), or 30 s have elapsed, the prior request is considered',
    '  # stale (renderer has likely already cancelled it via the host) and',
    '  # the next Enter falls through to a fresh dispatch.',
    '  if (( __termlnk_nl_waiting )); then',
    '    local now=$EPOCHSECONDS',
    '    local stale=0',
    '    (( now - __termlnk_nl_waiting_ts > 30 )) && stale=1',
    '    [[ "$BUFFER" != "$__termlnk_nl_waiting_buf" ]] && stale=1',
    '    (( CURSOR != __termlnk_nl_waiting_cur )) && stale=1',
    '    if (( stale )); then',
    '      __termlnk_nl_waiting=0',
    '    else',
    '      return',
    '    fi',
    '  fi',
    '  if [[ -z "${TERMLNK_NL_DISABLE:-}" && -n "$BUFFER" && "${BUFFER[1]}" == "#" && "$BUFFER" != *$\'\\n\'* ]]; then',
    '    local query="${BUFFER:1}"',
    '    query="${query# }"',
    '    if [[ -n "$query" ]]; then',
    '      print -s -- "$BUFFER"',
    '      __termlnk_nl_emit "$query"',
    '      __termlnk_nl_waiting=1',
    '      __termlnk_nl_waiting_ts=$EPOCHSECONDS',
    '      __termlnk_nl_waiting_buf="$BUFFER"',
    '      __termlnk_nl_waiting_cur=$CURSOR',
    '      return',
    '    fi',
    '  fi',
    '  zle .accept-line',
    '}',
    '',
    '# Register the widget synchronously. integration.zsh is itself sourced',
    '# from the first precmd (via __termlnk_si_init in our zdotdir/.zshenv),',
    '# so by this point the user .zshrc — including plugins that wrap',
    '# accept-line at load time, like zsh-autosuggestions — has already',
    '# finished. Deferring through another `add-zsh-hook precmd` would push',
    '# registration to the *next* prompt, which is too late for the very',
    '# first command the user types: their `# query` would just hit the',
    '# original (autosuggest-wrapped) accept-line and be treated as a',
    '# comment. Registering synchronously here makes the first Enter work.',
    'zle -N accept-line __termlnk_nl_accept_line',
    '',
  ].join('\n');
}

export function getBashIntegrationScript(): string {
  return [
    '# Termlnk Terminal - Bash Shell Integration (OSC 633)',
    '[[ $- == *i* ]] || return 0',
    '[[ -z "${__termlnk_si_loaded:-}" ]] || return 0',
    '__termlnk_si_loaded=1',
    '',
    // Cache remote env once so precmd does not fork on every prompt.
    '__termlnk_os="$(uname -s 2>/dev/null)"',
    '__termlnk_shell="bash"',
    'if [ -r /etc/os-release ]; then',
    "  __termlnk_distro=\"$(. /etc/os-release 2>/dev/null && printf '%s' \"$ID\")\"",
    'else',
    '  __termlnk_distro=""',
    'fi',
    '',
    // Quoted replacements stay literal under bash 5.2 `patsub_replacement`.
    '# OSC 633;E payload per the VS Code spec; result in __termlnk_reply (no subshell).',
    '__termlnk_escape() {',
    "  local v=\"$1\" bs='\\'",
    '  v=${v//"$bs"/"$bs$bs"}',
    "  v=${v//;/'\\x3b'}",
    "  v=${v// /'\\x20'}",
    "  v=${v//$'\\n'/'\\x0a'}",
    "  v=${v//$'\\t'/'\\x09'}",
    '  __termlnk_reply=${v//[[:cntrl:]]/}',
    '}',
    '',
    '__termlnk_command_start() {',
    '  __termlnk_escape "$1"',
    "  builtin printf '\\e]633;C\\a\\e]633;E;%s\\a' \"$__termlnk_reply\"",
    '}',
    '',
    '__termlnk_restore_status() { return \"$1\"; }',
    '',
    '__termlnk_prompt_hook() {',
    '  local s="${__termlnk_status:-$?}"',
    '  unset __termlnk_status',
    '  # Skip D before the first prompt; a D after an empty Enter has no open',
    '  # block and is ignored by the tracker.',
    '  if [[ -n "${__termlnk_prompted:-}" ]]; then',
    "    builtin printf '\\e]633;D;%d\\a' \"$s\"",
    '  fi',
    '  __termlnk_prompted=1',
    "  builtin printf '\\e]633;P;Cwd=%s\\a\\e]633;P;RemoteOS=%s\\a\\e]633;P;RemoteShell=%s\\a\\e]633;P;RemoteDistro=%s\\a\\e]633;A\\a' \\",
    '    "${PWD//[[:cntrl:]]/}" "$__termlnk_os" "$__termlnk_shell" "$__termlnk_distro"',
    "  [[ $PS1 == *'633;B'* ]] || PS1=\"$PS1\"'\\[\\e]633;B\\a\\]'",
    '  if [[ -n "${__termlnk_use_ps0:-}" ]]; then',
    '    __termlnk_histcmd=$HISTCMD',
    "    [[ $PS0 == *__termlnk_ps0_hook* ]] || PS0+='$(__termlnk_ps0_hook)'",
    '  else',
    '    __termlnk_armed=1',
    '  fi',
    '}',
    '',
    'if (( BASH_VERSINFO[0] > 4 || (BASH_VERSINFO[0] == 4 && BASH_VERSINFO[1] >= 4) )); then',
    '  __termlnk_use_ps0=1',
    '  # Runs in the PS0 command substitution, once per executed line (never for',
    '  # an empty line or PROMPT_COMMAND). Its output is part of PS0 itself.',
    '  __termlnk_ps0_hook() {',
    '    local cmd=""',
    '    # bash 5+: HISTCMD only advances when the line was saved, so an unsaved',
    '    # line (HISTCONTROL=ignorespace, history off) is not mislabelled with',
    '    # the previous entry. bash 4.4 does not keep HISTCMD current here.',
    '    if (( BASH_VERSINFO[0] < 5 || HISTCMD != __termlnk_histcmd )); then',
    '      cmd=$(HISTTIMEFORMAT= builtin history 1)',
    '      cmd="${cmd#*[[:digit:]][* ] }"',
    '    fi',
    '    __termlnk_command_start "$cmd"',
    '  }',
    'else',
    '  # bash < 4.4 has no PS0. The trap is armed by our hook, which runs last in',
    '  # PROMPT_COMMAND, so the next command it sees is the one the user typed.',
    '  __termlnk_debug_trap() {',
    '    [[ -n "${__termlnk_armed:-}" ]] || return 0',
    '    [[ $BASH_COMMAND == __termlnk_* ]] && return 0',
    '    __termlnk_armed=""',
    '    __termlnk_command_start "$BASH_COMMAND"',
    '  }',
    "  trap '__termlnk_debug_trap' DEBUG",
    'fi',
    '',
    '# Append the hook so it runs after the user\'s PROMPT_COMMAND, preserving its',
    '# type. Array entries (bash >= 5.1) each see the original $?; a scalar needs',
    '# the status captured up front and restored for the user\'s commands.',
    'if [[ "${PROMPT_COMMAND[*]:-}" != *__termlnk_prompt_hook* ]]; then',
    '  if [[ -z "${PROMPT_COMMAND[*]:-}" ]]; then',
    '    PROMPT_COMMAND="__termlnk_prompt_hook"',
    '  elif [[ $(builtin declare -p PROMPT_COMMAND 2>/dev/null) == "declare -a"* ]]; then',
    '    PROMPT_COMMAND+=("__termlnk_prompt_hook")',
    '  else',
    // Disarming first keeps the bash < 4.4 DEBUG trap from treating the user's
    // PROMPT_COMMAND entries as a typed command after an empty Enter.
    "    PROMPT_COMMAND='__termlnk_status=$? __termlnk_armed=; __termlnk_restore_status \"$__termlnk_status\"; '\"$PROMPT_COMMAND\"",
    "    [[ $PROMPT_COMMAND =~ (\\;[[:space:]]*|$'\\n')$ ]] || PROMPT_COMMAND+=';'",
    "    PROMPT_COMMAND+=' __termlnk_prompt_hook'",
    '  fi',
    'fi',
    '',
  ].join('\n');
}

export function getFishIntegrationScript(): string {
  return [
    '# Termlnk Terminal - Fish Shell Integration (OSC 633)',
    'status is-interactive; or exit 0',
    'set -q __termlnk_si_loaded; and exit 0',
    'set -g __termlnk_si_loaded 1',
    '',
    '# Cache remote env once so postexec does not fork on every prompt.',
    '# `sh -c` is needed because fish has no `.` builtin for /etc/os-release.',
    'set -g __termlnk_os (uname -s 2>/dev/null)',
    'set -g __termlnk_shell "fish"',
    'set -g __termlnk_distro (sh -c \'. /etc/os-release 2>/dev/null && printf "%s" "$ID"\' 2>/dev/null)',
    '',
    'function __termlnk_fish_prompt --on-event fish_prompt',
    "  printf '\\e]633;A\\a'",
    'end',
    '',
    'function __termlnk_fish_prompt_end --on-event fish_prompt',
    "  printf '\\e]633;B\\a'",
    'end',
    '',
    '# OSC 633;E payload per the VS Code spec (fish string ops are line-based).',
    'function __termlnk_escape',
    '  set -l lines (string split \\n -- "$argv")',
    "  set lines (string replace -a -- '\\\\' '\\\\\\\\' $lines)",
    "  set lines (string replace -a -- ';' '\\\\x3b' $lines)",
    "  set lines (string replace -a -- ' ' '\\\\x20' $lines)",
    "  set lines (string replace -a -- \\t '\\\\x09' $lines)",
    "  set lines (string replace -a -r -- '[[:cntrl:]]' '' $lines)",
    "  string join -- '\\\\x0a' $lines",
    'end',
    '',
    'function __termlnk_preexec --on-event fish_preexec',
    "  printf '\\e]633;C\\a\\e]633;E;%s\\a' (__termlnk_escape $argv)",
    'end',
    '',
    'function __termlnk_postexec --on-event fish_postexec',
    "  printf '\\e]633;D;%d\\a' $status",
    "  printf '\\e]633;P;Cwd=%s\\a' (string replace -a -r -- '[[:cntrl:]]' '' $PWD)",
    "  printf '\\e]633;P;RemoteOS=%s\\a' $__termlnk_os",
    "  printf '\\e]633;P;RemoteShell=%s\\a' $__termlnk_shell",
    "  printf '\\e]633;P;RemoteDistro=%s\\a' $__termlnk_distro",
    'end',
    '',
    '# Natural-language query interception (`# <query>` → OSC 633;Q;<base64>).',
    '# fish_preexec does NOT fire for comment-only lines, so we bind \\r and \\n',
    '# at the readline level. Disable by `set -gx TERMLNK_NL_DISABLE 1` in user rc.',
    '#',
    '# `commandline` is intentionally NOT cleared after dispatch: the user keeps',
    '# seeing their `# query` while the host calls the LLM, and the renderer',
    '# spinner has a stable column to paint at. The host writes \\x15<command>',
    '# when the suggestion arrives, which fish maps to backward-kill-line and',
    '# then inserts the command. `__termlnk_nl_waiting` blocks duplicate',
    '# dispatch within a 30 s window or until fish_prompt fires again.',
    'function __termlnk_nl_emit',
    '  if type -q base64',
    '    set -l enc (printf \'%s\' $argv[1] | base64 | tr -d \'\\n\')',
    "    printf '\\e]633;Q;%s\\a' $enc",
    '  end',
    'end',
    '',
    'set -g __termlnk_nl_waiting 0',
    'set -g __termlnk_nl_waiting_ts 0',
    'set -g __termlnk_nl_waiting_buf ""',
    'set -g __termlnk_nl_waiting_cur 0',
    'function __termlnk_nl_reset_waiting --on-event fish_prompt',
    '  set -g __termlnk_nl_waiting 0',
    'end',
    '',
    'function __termlnk_nl_execute',
    '  set -l buf (commandline)',
    '  set -l cur (commandline -C)',
    '  # Decide whether the prior dispatch is still the active one. If the',
    '  # user has typed/deleted (buf changed), moved the cursor (cur changed),',
    '  # or 30 s have elapsed, the prior request is considered stale (the',
    '  # renderer has likely already cancelled it via the host) and Enter',
    '  # falls through to a fresh dispatch.',
    '  if test "$__termlnk_nl_waiting" = "1"',
    '    set -l now (date +%s)',
    '    set -l stale 0',
    '    if test (math "$now - $__termlnk_nl_waiting_ts") -gt 30',
    '      set stale 1',
    '    end',
    '    if test "$buf" != "$__termlnk_nl_waiting_buf"',
    '      set stale 1',
    '    end',
    '    if test "$cur" -ne "$__termlnk_nl_waiting_cur"',
    '      set stale 1',
    '    end',
    '    if test "$stale" = "1"',
    '      set -g __termlnk_nl_waiting 0',
    '    else',
    '      return',
    '    end',
    '  end',
    '  if test -z "$TERMLNK_NL_DISABLE"; and string match -q -- \'#*\' $buf',
    '    set -l query (string sub -s 2 -- $buf)',
    '    set query (string trim -l -- $query)',
    '    if test -n "$query"',
    '      __termlnk_nl_emit $query',
    '      set -g __termlnk_nl_waiting 1',
    '      set -g __termlnk_nl_waiting_ts (date +%s)',
    '      set -g __termlnk_nl_waiting_buf "$buf"',
    '      set -g __termlnk_nl_waiting_cur "$cur"',
    '      return',
    '    end',
    '  end',
    '  commandline -f execute',
    'end',
    '',
    '# Bind in the active mode. Vi mode users can rebind manually if needed.',
    'bind \\r __termlnk_nl_execute 2>/dev/null',
    'bind \\n __termlnk_nl_execute 2>/dev/null',
    '',
  ].join('\n');
}

export type SupportedRemoteShell = 'bash' | 'zsh' | 'fish';

export function getIntegrationScriptForShell(shell: string): string | null {
  switch (shell) {
    case 'bash':
      return getBashIntegrationScript();
    case 'zsh':
      return getZshIntegrationScript();
    case 'fish':
      return getFishIntegrationScript();
    default:
      return null;
  }
}

/** `--rcfile` makes bash a non-login shell, so this reproduces the SSH login profile chain. */
export function getBashSshRcFile(): string {
  return [
    '# Termlnk Terminal - Bash shell integration rcfile (SSH bootstrap)',
    '# Replicate the profile chain an SSH login shell would normally source.',
    '[ -r /etc/profile ] && . /etc/profile',
    'if [ -r "$HOME/.bash_profile" ]; then',
    '  . "$HOME/.bash_profile"',
    'elif [ -r "$HOME/.bash_login" ]; then',
    '  . "$HOME/.bash_login"',
    'else',
    '  [ -r "$HOME/.profile" ] && . "$HOME/.profile"',
    '  [ -r /etc/bash.bashrc ] && . /etc/bash.bashrc',
    '  [ -r "$HOME/.bashrc" ] && . "$HOME/.bashrc"',
    'fi',
    '',
    getBashIntegrationScript(),
  ].join('\n');
}

export interface ISshBootstrapOptions {
  /** Never includes TERM: overriding it breaks remotes whose terminfo lacks that entry. */
  identityEnv?: Record<string, string>;
}

// Values are embedded into single-quoted `export` lines, so anything outside
// this charset is DROPPED rather than escaped: a missing identity marker only
// costs an inline image, while a mis-escaped value would break the login shell.
const IDENTITY_ENV_KEY_RE = /^[A-Z_][A-Z0-9_]*$/;
const IDENTITY_ENV_VALUE_RE = /^[\w.:-]+$/;

function buildIdentityExportLines(identityEnv: Record<string, string> | undefined): string[] {
  if (!identityEnv) {
    return [];
  }

  const lines: string[] = [];
  for (const [key, value] of Object.entries(identityEnv)) {
    if (!IDENTITY_ENV_KEY_RE.test(key) || !IDENTITY_ENV_VALUE_RE.test(value)) {
      continue;
    }
    lines.push(`export ${key}='${value}'`);
  }
  return lines;
}

export function buildSshBootstrapCommand(options: ISshBootstrapOptions = {}): string {
  const bashRc = b64(getBashSshRcFile());
  const zshenv = b64(getZshEnvBootstrap());
  const zshScript = b64(getZshIntegrationScript());
  const fishScript = b64(getFishIntegrationScript());

  // POSIX sh. Any `exec` here replaces the `sh` process with the user's shell.
  const inner = [
    '# Termlnk SSH shell-integration bootstrap',
    // Exported before any `exec` below so the user's shell inherits them.
    ...buildIdentityExportLines(options.identityEnv),
    'dir="${XDG_DATA_HOME:-$HOME/.local/share}/termlnk/si"',
    'mkdir -p "$dir/zdotdir" 2>/dev/null',
    '__tlk_w() {',
    '  # $1 = dest path, $2 = base64 payload',
    '  (printf %s "$2" | base64 -d 2>/dev/null || printf %s "$2" | base64 -D 2>/dev/null) > "$1"',
    '  chmod 600 "$1" 2>/dev/null || true',
    '}',
    `__tlk_w "$dir/bashrc" '${bashRc}'`,
    `__tlk_w "$dir/zdotdir/.zshenv" '${zshenv}'`,
    `__tlk_w "$dir/zdotdir/integration.zsh" '${zshScript}'`,
    `__tlk_w "$dir/fish.fish" '${fishScript}'`,
    '__tlk_shell="${SHELL:-/bin/sh}"',
    'case "$__tlk_shell" in',
    '  */bash|bash) exec "$__tlk_shell" --rcfile "$dir/bashrc" -i ;;',
    '  */zsh|zsh)',
    '    export TERMLNK_ORIGINAL_ZDOTDIR="${ZDOTDIR:-$HOME}"',
    '    export ZDOTDIR="$dir/zdotdir"',
    '    exec "$__tlk_shell" -i',
    '    ;;',
    '  */fish|fish) exec "$__tlk_shell" -i -C "source $dir/fish.fish" ;;',
    '  *) exec "$__tlk_shell" -i ;;',
    'esac',
  ].join('\n');

  const outer = b64(inner);
  // `sh -c` rather than a pipe into sh: the exec'd shell inherits sh's stdin, and a
  // drained pipe would make it read EOF and exit right after connect.
  // The base64 alphabet has no quotes or whitespace, so it is safe as a bare printf arg.
  return `sh -c 'eval "$(printf %s ${outer} | base64 -d 2>/dev/null || printf %s ${outer} | base64 -D 2>/dev/null)"'`;
}

function b64(s: string): string {
  return Buffer.from(s, 'utf8').toString('base64');
}
