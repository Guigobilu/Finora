// ======================================================================
// Service Worker do Finora
// Guarda o "casco" do app (HTML, manifest, ícones) em cache para que o
// app abra e funcione normalmente mesmo sem internet. Os DADOS do
// usuário (contas, metas, lançamentos, rendas) NÃO ficam aqui — eles
// moram no IndexedDB, que é gerenciado direto pela página (finora-app.html)
// e sobrevive independente da rede.
// ======================================================================

const CACHE_NAME = 'finora-cache-v5';

// Arquivos essenciais para o app abrir offline.
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .catch((err) => console.error('Falha ao pré-cachear o app:', err))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

// Estratégia "cache first, atualiza em segundo plano": abre rápido e
// funciona offline; quando há internet, atualiza o cache silenciosamente
// para a próxima visita.
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  // Navegação (abrir o app, dar refresh, reabrir depois de fechado):
  // tenta a rede primeiro pra pegar a versão mais nova, e se não tiver
  // internet, cai direto pro HTML salvo em cache — é isso que garante
  // o app abrir offline mesmo sem bater exatamente na mesma URL cacheada.
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request).catch(() =>
        caches.match('./index.html').then((r) => r || caches.match('./'))
      )
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      const networkFetch = fetch(event.request)
        .then((networkResponse) => {
          // status 200 = resposta normal do mesmo site.
          // type 'opaque' = recurso de outra origem (ex: fontes do Google)
          // — não dá pra checar o status, mas vale cachear assim mesmo
          // pra funcionar offline.
          if (networkResponse && (networkResponse.status === 200 || networkResponse.type === 'opaque')) {
            const clone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return networkResponse;
        })
        .catch(() => cachedResponse);

      return cachedResponse || networkFetch;
    })
  );
});

