# Kendi sahneni yazma

Sahne, tek bir HTML sayfasıdır. Saati uygulama yürütür ve sayfayı kare kare çizer, bu yüzden sonuç her bilgisayarda aynıdır.

```html
<html data-composition-variables='[{"id":"yazi","type":"text","label":"Yazı","default":"Merhaba"}]'>
<body>
  <h1 data-var="yazi"></h1>
  <script>
    const h = document.querySelector('h1')
    makara.onFrame(({ frame, time, progress }) => {
      h.style.opacity = makara.interpolate(frame, [0, 15], [0, 1])
      h.style.transform = `scale(${makara.spring(time)})`
    })
  </script>
</body>
</html>
```

- CSS animasyonları ve `data-start`, `data-duration` ile zamanlanan öğeler de çalışır.
- Değişken türleri: `text`, `lines`, `number`, `color`, `image`.
- Zemin vermezsen sahne saydam olur ve videonun üstüne konabilir.
- Boyutları `vmin` ile ver ki her kare oranında düzgün dursun.

