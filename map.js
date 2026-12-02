/* =========================================================
   Café Finder — interactive map page (Leaflet + OpenStreetMap)
   List and map stay in sync: pick a café in either one and the
   other highlights it.
   ========================================================= */
(function ($) {
  "use strict";

  $(function () {
    if ($("body").data("page") !== "map" || !window.L) return;
    var CF = window.CF, Store = CF.Store, esc = CF.esc;

    var isDesktop = function () { return window.matchMedia("(min-width: 900px)").matches; };
    var PANEL_W = 412; // desktop list panel width incl. margin

    var state = { q: "", filter: "all", active: null, visible: [] };
    var markers = {};
    var $panel = $("#mapPanel"), $list = $("#mapList"), $preview = $("#preview");

    /* ---------- Map ---------- */
    var map = L.map("map", { zoomControl: false, tap: true }).setView([43.6555, -79.392], 13);
    CF.tiles().addTo(map);
    L.control.zoom({ position: "bottomright" }).addTo(map);

    // "Near me" button
    var Locate = L.Control.extend({
      options: { position: "bottomright" },
      onAdd: function () {
        var el = L.DomUtil.create("div", "leaflet-bar");
        el.innerHTML = '<a href="#" class="map-ctrl-btn" title="Show my location" role="button" aria-label="Show my location"><i class="bi bi-cursor"></i></a>';
        L.DomEvent.disableClickPropagation(el);
        L.DomEvent.on(el.firstChild, "click", function (e) { L.DomEvent.preventDefault(e); locate(); });
        return el;
      }
    });
    map.addControl(new Locate());

    var meMarker;
    function locate() {
      if (!navigator.geolocation) { CF.toast("Location isn't available in this browser"); return; }
      CF.toast("Finding you…");
      navigator.geolocation.getCurrentPosition(function (pos) {
        var ll = [pos.coords.latitude, pos.coords.longitude];
        if (meMarker) meMarker.setLatLng(ll);
        else meMarker = L.marker(ll, { icon: L.divIcon({ className: "", html: '<div class="me-dot"></div>', iconSize: [16, 16], iconAnchor: [8, 8] }), interactive: false }).addTo(map);
        map.flyTo(ll, 15, { duration: 0.8 });
      }, function () { CF.toast("Couldn't get your location"); }, { enableHighAccuracy: true, timeout: 10000 });
    }

    var layer = L.layerGroup().addTo(map);
    CF.cafes.forEach(function (c) {
      var m = L.marker([c.lat, c.lng], { icon: CF.pinIcon(Store.isSaved(c.id)), title: c.name, riseOnHover: true, alt: c.name });
      m.bindTooltip(esc(c.name), { direction: "top", offset: [0, -10], className: "cafe-tip" });
      m.on("click", function () { select(c.id, "marker"); });
      markers[c.id] = m;
    });

    /* ---------- Filters + list ---------- */
    function filtered() {
      return CF.sortCafes(CF.cafes.filter(function (c) { return CF.matchesFilter(c, state.filter) && CF.matchesQuery(c, state.q); }));
    }

    function listItem(c) {
      return '<div class="list-item' + (c.id === state.active ? " active" : "") + '" data-id="' + esc(c.id) + '" role="button" tabindex="0" aria-label="Show ' + esc(c.name) + ' on the map">' +
        CF.art(c) +
        '<div class="info"><h3>' + esc(c.name) + '</h3><div class="meta">' + esc(c.category) + " · " + esc(CF.street(c)) + "</div></div>" +
        CF.saveBtn(c) + "</div>";
    }

    function render(fit) {
      var $chips = $("#mapChips"), scroll = $chips.scrollLeft();
      $chips.html(CF.chipsHTML(state.filter)).scrollLeft(scroll);
      var list = filtered();
      state.visible = list.map(function (c) { return c.id; });
      $("#mapCount").text(list.length + (list.length === 1 ? " café" : " cafés") + " on the map");
      $list.html(list.length ? list.map(listItem).join("") :
        '<div class="empty" style="margin:10px 6px"><i class="bi bi-cup"></i><h3>No matches</h3>Try another search or filter.</div>');

      layer.clearLayers();
      list.forEach(function (c) { layer.addLayer(markers[c.id]); });
      if (state.active && state.visible.indexOf(state.active) === -1) deselect();
      if (state.active) setMarkerActive(state.active, true);

      if (fit && list.length) {
        var b = L.latLngBounds(list.map(function (c) { return [c.lat, c.lng]; }));
        map.flyToBounds(b, fitPadding({ maxZoom: 16, duration: 0.6 }));
      }
    }

    function fitPadding(opts) {
      if (isDesktop()) { opts.paddingTopLeft = [PANEL_W + 24, 40]; opts.paddingBottomRight = [40, 40]; }
      else { opts.paddingTopLeft = [30, 30]; opts.paddingBottomRight = [30, $panel.outerHeight() + 20]; }
      return opts;
    }

    /* ---------- Selection ---------- */
    function setMarkerActive(id, on) {
      var m = markers[id];
      if (!m) return;
      var el = m.getElement();
      if (el) $(el).toggleClass("active", on);
      m.setZIndexOffset(on ? 1000 : 0);
    }

    function select(id, from) {
      var c = CF.byId(id);
      if (!c) return;
      if (state.active) setMarkerActive(state.active, false);
      state.active = id;
      setMarkerActive(id, true);

      $list.find(".list-item").removeClass("active");
      var $item = $list.find('.list-item[data-id="' + id + '"]').addClass("active");
      if (from !== "list" && $item.length) {
        var top = $item.position().top + $list.scrollTop() - 60;
        $list.stop().animate({ scrollTop: top }, 300);
      }

      showPreview(c);

      if (!isDesktop() && from === "list") setSheet("collapsed");
      // Keep the marker in the visible part of the map (not under the panel)
      var zoom = Math.max(map.getZoom(), 15);
      var pt = map.project([c.lat, c.lng], zoom);
      if (isDesktop()) pt = pt.subtract([PANEL_W / 2, 0]);
      else pt = pt.add([0, 60]);
      var target = map.unproject(pt, zoom);
      if (from === "marker" && map.getZoom() >= 15 && map.getBounds().pad(-0.2).contains([c.lat, c.lng])) return;
      map.flyTo(target, zoom, { duration: 0.6 });

      var url = new URL(location.href);
      url.searchParams.set("cafe", id);
      history.replaceState(null, "", url);
    }

    function deselect() {
      if (state.active) setMarkerActive(state.active, false);
      state.active = null;
      $list.find(".list-item").removeClass("active");
      $preview.removeClass("show").attr("aria-hidden", "true");
      var url = new URL(location.href);
      url.searchParams.delete("cafe");
      history.replaceState(null, "", url);
    }

    function showPreview(c) {
      $preview.html(
        '<button class="preview-close" aria-label="Close preview"><i class="bi bi-x"></i></button>' +
        CF.art(c) +
        '<div class="preview-body"><h3>' + esc(c.name) + "</h3>" +
        '<div class="meta">' + esc(c.category) + "</div>" +
        '<div class="meta">' + (c.address ? esc(CF.street(c) + ", " + CF.city(c)) : "Address not listed") + "</div>" +
        '<div class="preview-actions">' +
          '<a class="btn-cafe sm" href="cafe.html?id=' + encodeURIComponent(c.id) + '">View café</a>' +
          '<a class="btn-cafe sm ghost" href="' + CF.directionsUrl(c) + '" target="_blank" rel="noopener"><i class="bi bi-sign-turn-right"></i>Directions</a>' +
        "</div></div>"
      ).addClass("show").attr("aria-hidden", "false");
      // Bookmark inside the preview (re-uses global save handling)
      $preview.find(".cafe-art").css("position", "relative").append(CF.saveBtn(c));
    }

    /* ---------- Mobile bottom sheet ---------- */
    function setSheet(mode) {
      $panel.removeClass("expanded collapsed");
      if (mode) $panel.addClass(mode);
      $(".map-layout").attr("data-sheet", mode || "half");
      setTimeout(function () { map.invalidateSize(); }, 360);
    }
    $("#sheetHandle").on("click", function () {
      if ($panel.hasClass("collapsed")) setSheet("");
      else if ($panel.hasClass("expanded")) setSheet("collapsed");
      else setSheet("expanded");
    });
    $("#mapSearch input").on("focus", function () { if (!isDesktop()) setSheet("expanded"); });

    /* ---------- Events ---------- */
    var t;
    $("#mapSearch input").on("input", function () {
      var v = this.value;
      clearTimeout(t);
      t = setTimeout(function () { state.q = $.trim(v); render(true); }, 150);
    });
    $("#mapSearch").on("submit", function (e) {
      e.preventDefault();
      $(this).find("input").trigger("blur");
      if (!isDesktop()) setSheet("");
    });
    $("#mapChips").on("click", "[data-filter]", function () {
      state.filter = $(this).data("filter");
      render(true);
    });
    $list.on("click", ".list-item", function (e) {
      if ($(e.target).closest("[data-save]").length) return;
      select($(this).data("id"), "list");
    });
    $list.on("keydown", ".list-item", function (e) {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select($(this).data("id"), "list"); }
    });
    $preview.on("click", ".preview-close", deselect);
    map.on("click", deselect);
    $(document).on("keydown", function (e) { if (e.key === "Escape") deselect(); });

    // Keep marker colour in sync with saved state
    $(document).on("cafe:saved", function (e, id, on) {
      var m = markers[id];
      if (!m) return;
      m.setIcon(CF.pinIcon(on));
      if (state.active === id) setMarkerActive(id, true);
      if (state.filter === "saved") render(false);
    });

    $(window).on("resize", function () { map.invalidateSize(); });

    /* ---------- Start ---------- */
    render(false);
    var initial = CF.param("cafe");
    if (initial && CF.byId(initial)) {
      setTimeout(function () { select(initial, "url"); }, 150);
    } else {
      map.fitBounds(L.latLngBounds(CF.cafes.filter(function (c) {
        // fit to downtown cluster on first load (ignore far-out suburbs)
        return c.lat > 43.63 && c.lat < 43.69 && c.lng > -79.46 && c.lng < -79.33;
      }).map(function (c) { return [c.lat, c.lng]; })), fitPadding({ maxZoom: 15 }));
    }
  });
})(jQuery);
