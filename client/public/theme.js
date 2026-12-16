try {
  if (localStorage.getItem('skillloop.theme') === 'dark') document.documentElement.dataset.theme = 'dark'
} catch { /* Storage is optional. */ }
