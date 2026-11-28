# Idade Cultural

Você tem uma idade no RG e outra nas lembranças. O Idade Cultural estima a segunda. Todo o cálculo acontece no navegador; não há backend, login, cookies ou analytics.

## Rodar localmente

Não há build nem dependências. Em um servidor estático local, por exemplo:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Abra `http://localhost:8000`. Se a porta estiver ocupada, escolha outra. A execução direta via `file://` não é recomendada, principalmente para Clipboard API e Web Share.

## Testes

O motor é CommonJS no Node, mas usa os mesmos arquivos no navegador.

```sh
node tests/engine.test.js
node --check js/app.js
node --check js/share.js
node tests/simulate.js --quick --runs 10
node tests/questions.test.js
```

A simulação completa solicitada (200 partidas para cada ano de nascimento, conjunto separado de calibração/validação) pode ser rodada com:

```sh
node tests/simulate.js > validation-report.json
node tests/simulate.js --calibration > calibration-report.json
```

As sementes de calibração e validação são separadas. O gerador da simulação usa uma curva logística própria, deslocamento individual, viés de familiaridade normal, 10% de respostas trocadas e 5% de incerteza quando o jogador viveu o item, sem reutilizar diretamente a fórmula de probabilidade do motor.

### Relatório de validação (2026)

Foram simuladas 13.200 partidas: 200 para cada ano de nascimento entre 1951 e 2016. Este relatório é anterior ao sorteio das duas primeiras perguntas; os resultados brutos agregados ficam em [tests/validation-report.json](./tests/validation-report.json).

| Métrica | Resultado | Meta |
| --- | ---: | ---: |
| Erro absoluto médio | 3,86 anos | informativo |
| Mediana do erro | 2,0 anos | ≤ 3 |
| Acertos em ±3 anos | 71,75% | ≥ 60% |
| Perguntas por partida (média) | 11,47 | ≤ 15 |
| p90 de perguntas | 16 | ≤ 20 |

| Faixa de nascimento | Erro médio | Mediana | Em ±3 anos |
| --- | ---: | ---: | ---: |
| 1951–1962 | 4,98 | 2 | 71,38% |
| 1963–1974 | 3,60 | 2 | 71,79% |
| 1975–1986 | 3,26 | 2 | 71,88% |
| 1987–2000 | 3,16 | 2 | 73,61% |
| 2001–2016 | 4,30 | 2 | 70,28% |

Todas as metas do simulador foram atingidas. Como melhoria futura, priorizaria itens curtos, específicos e verificados para 1951–1962 e 2001–2016, faixas com maior erro médio — sem alterar os parâmetros do motor apenas para otimizar este gerador.

## Configuração

Edite [js/config.js](./js/config.js):

- nome e subtítulo do site;
- `shortUrl`: URL pública completa da página inicial, usada no card, no QR Code e nos metadados;
- `ogImageUrl`: URL pública completa de `assets/og-image.png`;
- `pixUrl` e `contactEmail`: destino Pix e e-mail (opcionais; os links ficam ocultos quando vazios);
- parâmetros do motor (idades, confiança, parada e penalidades);
- dimensões dos cards.

Os campos a preencher estão marcados com `PREENCHER` e começam vazios. No teste local, o QR Code usa a URL da página inicial do servidor local. Antes de publicar, preencha os dois URLs públicos e execute:

```sh
node scripts/publication-metadata.js
```

O comando atualiza os metadados estáticos de `index.html` (Open Graph, Twitter e JSON-LD) a partir da configuração. Execute-o novamente sempre que mudar esses URLs: redes sociais não costumam executar JavaScript para ler metadados. O site continua estático e não precisa de build ou dependências.

## Adicionar perguntas

Edite `QUESTIONS` em [js/questions.js](./js/questions.js). Cada item precisa de:

```js
{
  id: "item-unico",
  categoria: "cotidiano",
  texto: "Você já viveu este item?",
  dica: "Contexto curto e opcional.",
  periodo: [[1998, 2005]],       // anos reais em alta; use "atual" quando aplicável
  idade: [8, 25],               // alvo de vivência; null amplia ao início do domínio
  tipo: "V",                    // V: vivência pura; C: cultura que sobrevive
  piso: 0.08,                   // probabilidade residual para quem nasceu depois
  pisoAntes: 0.08,              // residual para quem era mais velho que o alvo
  confianca: "alta"             // baixa quando a data precisa de revisão
}
```

Mantenha a vivência ativa no enunciado. Em itens infantis, escreva “quando você era criança”. O motor calcula `inicio - idadeMax` e `fim - idadeMin` e une remakes ou reprises.

## Como o motor funciona

O estado é uma distribuição uniforme sobre os anos de nascimento entre `ano atual - 75` e `ano atual - 10`. Cada resposta atualiza essa distribuição por uma verossimilhança. A seleção usa ganho esperado de informação e sorteia entre as cinco melhores candidatas desde a primeira pergunta. Nas duas primeiras, prioriza perguntas com janelas amplas; depois, penaliza repetição de categoria/janelas. Assim, as partidas podem variar, embora perguntas possam se repetir entre tentativas. O resultado é a idade a partir da mediana, sempre apenas após 8 a 20 respostas, salvo o teto.

O histórico armazena `{ questionId, answer, posterior }` localmente em memória. Voltar restaura o estado e a mesma pergunta sem novo sorteio.

## Compartilhamento

O card PNG é gerado em Canvas em 1080×1350, com opção 1080×1920. O QR Code usa uma cópia local da biblioteca qrcodejs (MIT), em `js/vendor/`, sem chamadas externas. Salvar, copiar e Web Share são tentados apenas após interação; há fallback para download.

## Publicação

Todo o projeto pode ser hospedado como pasta estática:

- **Cloudflare Pages:** conecte o repositório, framework preset `None`, build command vazio, output directory `/`.
- **Netlify:** base e publish directory são a raiz; não configure comando de build.
- **Vercel:** importe como “Other”, output directory `.` e build command vazio.
- **GitHub Pages:** habilite Pages com GitHub Actions ou publicação da branch/pasta raiz.

Configure o domínio DNS do provedor, habilite HTTPS e redirecione HTTP para HTTPS. Preencha a configuração e atualize os metadados estáticos como descrito acima. A imagem de compartilhamento está em [assets/og-image.png](./assets/og-image.png).

## Privacidade

Nada é armazenado ou enviado. O texto publicado fica em [privacidade.html](./privacidade.html). Se analytics sem cookies forem adicionados futuramente, atualize essa página antes da publicação e configure opção de privacidade clara.

## Verificação documental

Os períodos fundamentais do lote inicial foram revisados contra referências públicas e culturais. Nesta implementação, a verificação específica por busca web incluiu Orkut (Museu Eurisko), Tamagotchi (CNN Brasil e histórico oficial), Xou da Xuxa, o primeiro iPhone oficial no Brasil (CNN Brasil), Escrava Isaura e a popularização do VHS no Brasil. O registro detalhado foi incorporado à revisão do banco; itens sem fonte exata permanecem marcados como `confianca: "baixa"` em vez de receber certeza artificial.

## Perguntas de confiança baixa

As seguintes perguntas têm período ou alcance regional ainda estimado e precisam de revisão documental/local antes de uma atualização que amplie afirmações factuais:

- `q012` — funk carioca em aparelhagem de festa (termo e alcance regional).
- `q020` — outras fases do Sítio do Picapau Amarelo na televisão.
- `q025` — janela de Clube da Criança e TV Colosso.
- `q028` — chegada do Cartoon Network ao Brasil.
- `q029` — lançamentos brasileiros de Discovery Kids e Nickelodeon.
- `q033` — data de circulação da brincadeira de bafo.
- `q035` — período da brincadeira de elástico.
- `q036` — período das brincadeiras de bets/taco.
- `q037` — fabricação e queda de popularidade das bonecas Susi/Estrela.
- `q047` — pico de Beyblade no Brasil.
- `q058` — pico de uso brasileiro do Fotolog.
- `q059` — virada de adoção entre Orkut e Facebook.
- `q089` — chegada e popularidade de Kinder Ovo no Brasil.
- `q095` — datas de fabricação da Monareta e Caloi 10.
- `q099` — chegada dos patinetes elétricos compartilhados.
- `q113` — janela ampla de inspiração nas duplas olímpicas de vôlei.
- `q128` — consolidação da escova progressiva como tendência nacional.
- `q129` — pico das pulseirinhas de silicone.
- `q135` — adoção nacional de influenciadores de moda como referência.
- `q146` — período de adoção de Nextel/push-to-talk.
- `q153` — início da cultura de parcelamento sem juros.
- `q155` — datas de adoção doméstica de transferências no caixa eletrônico.
- `q170` — chegada de Alexa/Google Home ao Brasil.
- `n032` — período exato de “é tudo de bom”.
- `n033` — período exato de “lacrou”.
- `n034` — período exato de “cringe”.

## Créditos e licença de terceiros

O projeto contém apenas arte própria em HTML/CSS/SVG/Canvas. A biblioteca local qrcodejs mantém seu aviso MIT em `js/vendor/LICENSE-qrcodejs.txt`.
As fontes Liberation Sans Narrow, Liberation Sans e Liberation Mono são hospedadas localmente; suas licenças estão em `assets/fonts/`.
