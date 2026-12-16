# Google Search Console

## Código e publicação

O build do Vite copia `frontend/public/robots.txt` e `sitemap.xml` para a raiz do
site. O Express os serve com os tipos de conteúdo próprios e sem cache persistente.
O sitemap inicial lista as páginas institucionais, de catálogo e do guia. Não
inclui contas, administração, checkout nem resultados com filtros. É estático:
produtos individuais ainda são descobertos pelos links do catálogo; eles não são
adicionados automaticamente a este arquivo quando a dona cadastra novos itens.

O título inicial identifica a loja e São João del-Rei. A descrição existe no HTML
inicial e as páginas podem substituí-la sem duplicar a tag. O conteúdo do site
continua renderizado em React; isto não introduz renderização de conteúdo no servidor.
O favicon principal usa a logo existente de 180 × 180 pixels em `/favicon.png`,
um endereço estável sem hash do build. Sua exibição nas buscas depende de novo
rastreamento e processamento pelo Google.

Esta atualização não requer novas migrações ou troca de credenciais. Depois do
commit/push, na VPS, em `~/Aquarilandia/backend`:

```bash
git pull --ff-only origin fix/integracao-main-20261119
sudo docker compose --env-file .env.producao -f docker-compose.prod.yml up -d --build
sudo docker compose --env-file .env.producao -f docker-compose.prod.yml ps
curl -fsS https://aquarilandia.com.br/robots.txt
curl -fsS https://aquarilandia.com.br/sitemap.xml
curl -fsS https://aquarilandia.com.br/api/health
```

## Verificação do domínio

1. Abra https://search.google.com/search-console/ com a conta Google responsável
   pela loja. Adicione uma propriedade do tipo **Domínio**, `aquarilandia.com.br`,
   sem `https://` e sem caminhos.
2. Copie o registro TXT completo apresentado pelo Google (`google-site-verification=...`).
3. No Registro.br, abra o domínio, **DNS → Configurar zona DNS → Nova entrada**.
   Escolha **TXT** e deixe o nome vazio para a raiz do domínio (a interface mostra
   o sufixo `aquarilandia.com.br`). Cole o conteúdo completo no campo de dados.
4. Adicione e salve as alterações. Preserve os registros A/CNAME do site e os de
   envio de e-mail. Não altere os servidores DNS nem remova o TXT após verificar.
5. Volte ao Search Console e clique em **Verificar**. Se ainda não encontrar o TXT,
   aguarde sua publicação no DNS antes de tentar novamente.
6. Depois de publicar e conferir o XML acima, em **Sitemaps**, envie
   `https://aquarilandia.com.br/sitemap.xml`.
7. Na **Inspeção de URL**, consulte `https://aquarilandia.com.br/`, use o teste
   da URL publicada e, se estiver acessível/indexável, solicite a indexação.

Verificar o domínio não garante indexação ou posição nas buscas. A Inspeção de URL
é o lugar para conferir o que o Google efetivamente conseguiu carregar e renderizar.
Para descoberta local, a responsável também pode informar o site no Perfil da
Empresa no Google já pertencente à loja, sem criar cadastro duplicado.

Referências oficiais:
- https://support.google.com/webmasters/answer/9008080?hl=pt-BR
- https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap?hl=pt-br
