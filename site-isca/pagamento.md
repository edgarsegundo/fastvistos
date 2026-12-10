# Pagamento (assinatura da prévia)

Código no repo `microservicesadm`: app Django `assinaturas` (`microservicesadm/assinaturas/`). Aqui só
existe o link `/assinar/?site=<slug>` na prévia `dentista`.

## Resumo

Cliente escolhe plano em `site.ea.tv.br/assinar/`, preenche os dados e recebe um **Pix estático**
(copia e cola + QR). O Pix não avisa o sistema: o aviso vem no Discord, você confere o extrato e, no
admin, usa **Confirmar pagamento** no pedido. Só essa ação marca como pago.

## Debugar (local)

```bash
cd /Users/edgar/Repos/microservicesadm/microservicesadm
python manage.py migrate && python manage.py runserver
```

1. Admin `http://localhost:8000/admin/` → criar **Configuração de pagamento** e **Planos** (um anual e
   um mensal com o mesmo nome).
2. Abrir `http://localhost:8000/assinar/?site=meu-slug` e fazer um pedido.
3. Prévia apontando para o Django local: `ISCA_ASSINAR_URL=http://localhost:8000/assinar/ npm run dev:site-isca`.
4. Testes: `python manage.py test assinaturas.tests`.

| Sintoma | Causa provável |
|---|---|
| 503 na página | Sem configuração de pagamento ou sem plano ativo |
| "Muitas tentativas" | Limite por IP (8 pedidos/h) no Redis |
| Pix recusado no banco | Chave/nome errados; ver `Pedido.codigo_pix` no `manage.py shell` |
| "Já paguei" não registra | Ver Network em `POST /assinar/evento/` (429, 400, 404) |
| Sem aviso no Discord | `ASSINATURAS_DISCORD_WEBHOOK_URL` vazio ou errado |
| CSS sem classe nova | Rodar `assinaturas/compilar-css.sh` |

## Usar em produção

1. Commit e push do `microservicesadm` (o app já está no `main`; repita a cada mudança).
2. `.env` de produção: `ASSINATURAS_DISCORD_WEBHOOK_URL=<webhook>`; depois `./rebuild.sh` (sim para migrações).
3. Admin `sys.fastvistos.com.br/admin/` → cadastrar configuração (chave Pix, recebedor, WhatsApp) e planos.
4. nginx de `site.ea.tv.br`: bloco `/assinar/` (trecho pronto em `servidor.md`) e reload.
5. Conferir: `curl -s -o /dev/null -w '%{http_code}\n' https://site.ea.tv.br/assinar/` → 200.
6. Teste real: plano de R$ 1,00, pagar pelo seu banco, ver extrato e Discord; depois desativar o plano.
7. Dia a dia: aviso no Discord → conferir extrato → **Confirmar pagamento** no admin.
   Logs: `docker compose logs -f web | grep assinaturas`.
