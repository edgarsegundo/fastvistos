# Abre o túnel do banco (fv-db, porta 3307) ao entrar no projeto pelo terminal.
# Carregado pelo ~/.zshrc. O túnel continua aberto depois de fechar o terminal.
# Para encerrar: pkill -f 'ssh .*fv-db'

_fv_raiz=${${(%):-%x}:A:h:h}

_fv_tunel() {
  if [[ ${PWD:A}/ != $_fv_raiz/* ]]; then
    _fv_avisado=
    return 0
  fi
  if lsof -iTCP:3307 -sTCP:LISTEN >/dev/null 2>&1; then
    # avisa uma vez por entrada no projeto, não a cada subpasta
    [[ -n $_fv_avisado ]] || echo '✓ Túnel fv-db ativo na 3307'
    _fv_avisado=1
    return 0
  fi
  # ServerAlive: um túnel travado (Mac dormiu, rede caiu) se encerra sozinho
  ssh -fN -o ServerAliveInterval=30 -o ServerAliveCountMax=3 fv-db &&
    { _fv_avisado=1; echo '✓ Túnel fv-db aberto na 3307'; }
}

autoload -Uz add-zsh-hook
add-zsh-hook chpwd _fv_tunel
_fv_tunel # o terminal pode já abrir dentro da pasta
