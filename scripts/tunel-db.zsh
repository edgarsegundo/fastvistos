# Abre o túnel do banco (fv-db, porta 3307) ao entrar no projeto pelo terminal.
# Carregado pelo ~/.zshrc. O túnel continua aberto depois de fechar o terminal.
# Para encerrar: pkill -f 'ssh .*fv-db'

_fv_raiz=${${(%):-%x}:A:h:h}

_fv_tunel() {
  [[ ${PWD:A}/ == $_fv_raiz/* ]] || return 0
  lsof -iTCP:3307 -sTCP:LISTEN >/dev/null 2>&1 && return 0
  # ServerAlive: um túnel travado (Mac dormiu, rede caiu) se encerra sozinho
  ssh -fN -o ServerAliveInterval=30 -o ServerAliveCountMax=3 fv-db &&
    echo 'Túnel fv-db aberto na 3307'
}

autoload -Uz add-zsh-hook
add-zsh-hook chpwd _fv_tunel
_fv_tunel # o terminal pode já abrir dentro da pasta
