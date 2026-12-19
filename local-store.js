/* Almacenamiento local para Sweet Coffies.
   Guarda productos, pedidos y fotos en el navegador (localStorage),
   para que la página funcione sola, sin Claude, por ejemplo en GitHub Pages. */
(function () {
  // Los datos quedan guardados en este navegador y dispositivo; no se sincronizan entre equipos.
  var KEY = "sweetcoffies-v1";
  var SEED = [
    { id: "papi-pollo", name: "Papi pollo", category: "rapida", price: 3.5, stock: 20 },
    { id: "alitas", name: "Alitas", category: "rapida", price: 4.5, stock: 20 },
    { id: "hamburguesa", name: "Hamburguesa", category: "rapida", price: 3, stock: 20 },
    { id: "te-helado", name: "Té helado", category: "te-helado", price: 1.5, stock: 30 },
    { id: "te-caliente", name: "Té caliente", category: "te-caliente", price: 1, stock: 30 },
    { id: "cafe", name: "Café", category: "cafe", price: 1.25, stock: 30 },
    { id: "milkshake", name: "Milkshake", category: "milkshake", price: 2.75, stock: 20 },
    { id: "bebida", name: "Bebida", category: "bebidas", price: 1, stock: 40 }
  ];

  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

  function read() {
    try {
      var d = JSON.parse(localStorage.getItem(KEY));
      if (d && d.products && d.orders && d.photos) return d;
    } catch (e) { /* se crea de nuevo */ }
    return null;
  }
  function persist() { localStorage.setItem(KEY, JSON.stringify(state)); }

  var state = read();
  if (!state) {
    state = { products: {}, orders: {}, photos: {} };
    SEED.forEach(function (p) {
      state.products[p.id] = { name: p.name, category: p.category, price: p.price, stock: p.stock, photo: "" };
    });
    try { persist(); } catch (e) { /* sin almacenamiento: funciona solo mientras la página esté abierta */ }
  }

  var listeners = [];
  function notify() { listeners.slice().forEach(function (fn) { fn(); }); }

  function snapshot(col, q) {
    var docs = Object.keys(state[col] || {}).map(function (id) {
      var data = state[col][id];
      return { id: id, data: function () { return clone(data); } };
    });
    if (q.order) {
      var f = q.order.f, sign = q.order.dir === "desc" ? -1 : 1;
      docs.sort(function (a, b) {
        var x = a.data()[f], y = b.data()[f];
        return x === y ? 0 : (x > y ? 1 : -1) * sign;
      });
    }
    if (q.limit) docs = docs.slice(0, q.limit);
    return { docs: docs, size: docs.length, empty: docs.length === 0 };
  }

  function query(col, q) {
    return {
      orderBy: function (f, dir) { return query(col, { order: { f: f, dir: dir || "asc" }, limit: q.limit }); },
      limit: function (n) { return query(col, { order: q.order, limit: n }); },
      onSnapshot: function (next) {
        var fn = function () { next(snapshot(col, q)); };
        listeners.push(fn);
        setTimeout(fn, 0);
        return function () { listeners = listeners.filter(function (x) { return x !== fn; }); };
      }
    };
  }

  var db = {
    collection: function (col) {
      var base = query(col, {});
      base.add = function (data) {
        var id = newId();
        state[col] = state[col] || {};
        state[col][id] = clone(data);
        try { persist(); } catch (e) { delete state[col][id]; return Promise.reject({ code: "quota_exceeded" }); }
        notify();
        return Promise.resolve({ id: id });
      };
      return base;
    },
    doc: function (path) {
      var parts = path.split("/"), col = parts[0], id = parts[1];
      return {
        update: function (data) {
          if (!state[col] || !state[col][id]) return Promise.reject({ code: "invalid_argument" });
          var before = clone(state[col][id]);
          Object.assign(state[col][id], clone(data));
          try { persist(); } catch (e) { state[col][id] = before; return Promise.reject({ code: "quota_exceeded" }); }
          notify();
          return Promise.resolve();
        },
        delete: function () {
          if (state[col]) delete state[col][id];
          try { persist(); } catch (e) { /* se borra igual en memoria */ }
          notify();
          return Promise.resolve();
        }
      };
    }
  };

  var assets = {
    upload: function (blob, opts) {
      return new Promise(function (resolve, reject) {
        var r = new FileReader();
        r.onerror = function () { reject({ code: "invalid_request" }); };
        r.onload = function () {
          var id = newId();
          state.photos[id] = r.result;
          try { persist(); } catch (e) { delete state.photos[id]; reject({ code: "too_large" }); return; }
          resolve({ id: id, url: r.result, sizeBytes: blob.size, contentType: (opts && opts.type) || blob.type });
        };
        r.readAsDataURL(blob);
      });
    }
  };

  var downloads = {
    save: function (o) {
      return new Promise(function (resolve) {
        var blob = new Blob([o.data], { type: "text/html" });
        var a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = o.filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
        resolve({ status: "saved" });
      });
    }
  };

  window.__localPhotoSrc = function (id) { return state.photos[id] || ""; };
  window.claude = {
    use: function (name) {
      var map = { db: db, assets: assets, downloads: downloads };
      return Promise.resolve(map[name] || null);
    }
  };
})();
