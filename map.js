/* =========================================================
   Café Finder — Home: map + "Nearby Cafes" (Leaflet + OpenStreetMap)
   The list shows cafés in the part of the map you're looking at.
   Pick a card and its pin highlights; pick a pin and its card does.
   ========================================================= */
(function ($) {
  "use strict";

  $(function () {
    if ($("body").data("page") !== "home" || !window.L) return;
    var CF = window.CF, Store = CF.Store, esc = CF.esc;
    var isDesktop = function () { return window.matchMedia("(min-width: 900px)").matches; };

    var pref = Store.prefs()[0];
    var state = {
      q: "",
      filter: pref && CF.availableFilters().some(function (f) { return f.key === pref; }) ? pref : "all",
      active: null,
      me: null
    };
    var markers = {};
    var $layout = $(".home-layout"), $list = $("#cafeList"), $sheet = $("#sheet"), $preview = $("#preview"), $header = $(".header-section");

    // Avatar initial (the original "M" bubble) from the profile name
    $("#avatarInitial").text((Store.profile().name || "?").charAt(0).toUpperCase());

    /* ---------- Map ---------- */
    var map = L.map("map", { zoomControl: false }).setView([43.6555, -79.392], 14);
    CF.tiles().addTo(map);
    L.control.zoom({ position: "bottomright" }).addTo(map);

    var Locate = L.Control.extend({
      options: { position: "bottomright" },
      onAdd: function () {
        var el = L.DomUtil.create("div", "leaflet-bar");
        el.innerHTML = '<a href="#" class="map-ctrl-btn" title="Cafés near me" role="button" aria-label="Show cafés near me"><i class="bi bi-cursor"></i></a>';
        L.DomEvent.disableClickPropagation(el);
        L.DomEvent.on(el.firstChild, "click", function (e) { L.DomEvent.preventDefault(e); locate(); });
        return el;
      }
    });
    map.addControl(new Locate());

    var meMarker;
    function locate() {
      if (!navigator.geolocation) { CF.toast("Location isn't available in this browser"); return; }
      CF.toast("Finding cafés near you…");
      navigator.geolocation.getCurrentPosition(function (pos) {
        state.me = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        var ll = [state.me.lat, state.me.lng];
        if (meMarker) meMarker.setLatLng(ll);
        else meMarker = L.marker(ll, { icon: L.divIcon({ className: "", html: '<div class="me-dot"></div>', iconSize: [16, 16], iconAnchor: [8, 8] }), interactive: false }).addTo(map);
        $("#locationTitle").text("Near you");
        moveTo(L.latLng(ll), 15);
      }, function () { CF.toast("Couldn't get your location"); }, { enableHighAccuracy: true, timeout: 10000 });
    }

    var layer = L.layerGroup().addTo(map);
    CF.cafes.forEach(function (c) {
      var m = L.marker([c.lat, c.lng], { icon: CF.pinIcon(Store.isSaved(c.id)), title: c.name, riseOnHover: true, alt: c.name });
      m.bindTooltip(esc(c.name), { direction: "top", className: "cafe-tip" });
      m.on("click", function () { select(c.id, "marker"); });
      markers[c.id] = m;
    });

    /* ---------- Space the map can use (not under the header, sheet or preview) ---------- */
    function insets(withPreview) {
      if (isDesktop()) {
        var top = withPreview && $preview.hasClass("show") ? $preview.outerHeight() + 24 : 20;
        return { top: top, left: 412, right: 20, bottom: 20 };
      }
      var bottom = $sheet.outerHeight() + 16 + (withPreview ? $preview.outerHeight() + 10 : 0);
      return { top: $header.outerHeight() + 12, left: 16, right: 56, bottom: bottom };
    }
    function syncSheetHeight() { $layout[0].style.setProperty("--sheet-h", $sheet.outerHeight() + "px"); }

    var programmatic = false;
    function moveTo(latlng, zoom, withPreview) {
      var ins = insets(withPreview);
      var size = map.getSize();
      var targetX = (ins.left + size.x - ins.right) / 2, targetY = (ins.top + size.y - ins.bottom) / 2;
      var pt = map.project(latlng, zoom).add([size.x / 2 - targetX, size.y / 2 - targetY]);
      programmatic = true;
      map.flyTo(map.unproject(pt, zoom), zoom, { duration: 0.6 });
    }
    function fitTo(list, instant) {
      if (!list.length) return;
      var ins = insets(false);
      var bounds = L.latLngBounds(list.map(function (c) { return [c.lat, c.lng]; }));
      var opts = { paddingTopLeft: [ins.left, ins.top], paddingBottomRight: [ins.right, ins.bottom], maxZoom: 16 };
      if (instant) { map.fitBounds(bounds, $.extend(opts, { animate: false })); renderList(); return; }
      programmatic = true;
      map.flyToBounds(bounds, $.extend(opts, { duration: 0.6 }));
    }

    /* ---------- Filters + list ---------- */
    function matching() {
      return CF.cafes.filter(function (c) { return CF.matchesFilter(c, state.filter) && CF.matchesQuery(c, state.q); });
    }

    function renderMarkers() {
      layer.clearLayers();
      matching().forEach(function (c) { layer.addLayer(markers[c.id]); });
      if (state.active) setMarkerActive(state.active, true);
    }

    function renderList() {
      var all = matching();
      var origin = state.me || map.getCenter();
      origin = { lat: origin.lat, lng: origin.lng };
      var bounds = map.getBounds();
      // With a search, show every match; otherwise the cafés in view
      var list = state.q ? all : all.filter(function (c) { return bounds.contains([c.lat, c.lng]); });
      list = list.map(function (c) { return { c: c, d: CF.distanceKm(origin, c) }; }).sort(function (a, b) { return a.d - b.d; });

      $("#listCount").text(state.q
        ? list.length + (list.length === 1 ? " result" : " results")
        : list.length + (list.length === 1 ? " café" : " cafés") + " in this area");
      $("#showAll").prop("hidden", state.q || list.length >= all.length).text("Show all " + all.length);

      if (!list.length) {
        $list.html('<div class="empty" style="grid-column:1/-1;min-width:260px"><i class="bi bi-geo-alt"></i>' +
          (all.length ? "No cafés in this part of the map." : "No cafés match.") + "</div>");
      } else {
        $list.html(list.map(function (x, i) {
          return CF.cardHTML(x.c, i, { link: false, dist: state.me ? x.d : null });
        }).join(""));
        if (state.active) $list.find('.cafe-card[data-id="' + state.active + '"]').addClass("active");
      }
      syncSheetHeight();
    }

    function renderChips() {
      var $chips = $("#homeChips"), scroll = $chips.scrollLeft();
      $chips.html(CF.chipsHTML(state.filter)).scrollLeft(scroll);
    }

    function refresh(fit) {
      renderChips();
      renderMarkers();
      if (state.active && !matching().some(function (c) { return c.id === state.active; })) deselect();
      if (fit) fitTo(matching()); else renderList();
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

      $list.find(".cafe-card").removeClass("active");
      var card = $list.find('.cafe-card[data-id="' + id + '"]').addClass("active")[0];
      if (card && from !== "list") card.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });

      showPreview(c);

      var keepView = from === "marker" && map.getZoom() >= 15;
      if (!keepView) moveTo(L.latLng(c.lat, c.lng), Math.max(map.getZoom(), 15), true);

      var url = new URL(location.href);
      url.searchParams.set("cafe", id);
      history.replaceState(null, "", url);
    }

    function deselect() {
      if (state.active) setMarkerActive(state.active, false);
      state.active = null;
      $list.find(".cafe-card").removeClass("active");
      $preview.removeClass("show").attr("aria-hidden", "true");
      var url = new URL(location.href);
      url.searchParams.delete("cafe");
      history.replaceState(null, "", url);
    }

    function showPreview(c) {
      var dist = state.me ? " · " + CF.fmtDist(CF.distanceKm(state.me, c)) + " away" : "";
      $preview.html(
        '<button class="preview-close" aria-label="Close preview"><i class="bi bi-x"></i></button>' +
        CF.art(c) +
        '<div class="preview-body"><h3>' + esc(c.name) + "</h3>" +
        '<div class="meta">' + esc(c.category) + esc(dist) + "</div>" +
        '<div class="meta">' + (c.address ? esc(CF.street(c) + ", " + CF.city(c)) : "Address not listed") + "</div>" +
        '<div class="preview-actions">' +
          '<a class="btn-cafe sm" href="cafe.html?id=' + encodeURIComponent(c.id) + '">View café</a>' +
          '<a class="btn-cafe sm ghost" href="' + CF.directionsUrl(c) + '" target="_blank" rel="noopener"><i class="bi bi-sign-turn-right"></i>Directions</a>' +
        "</div></div>"
      ).addClass("show").attr("aria-hidden", "false");
      $preview.find(".cafe-art").append(CF.saveBtn(c));
    }

    /* ---------- Events ---------- */
    map.on("moveend", function () {
      // After a selection the list stays put; after the user pans, it updates to what's in view
      if (programmatic) {
        programmatic = false;
        if (state.active && $list.find('.cafe-card[data-id="' + state.active + '"]').length) return;
      }
      renderList();
      var card = state.active && $list.find('.cafe-card[data-id="' + state.active + '"]')[0];
      if (card) card.scrollIntoView({ block: "nearest", inline: "center" });
    });

    var t;
    $("#homeSearch input").on("input", function () {
      var v = this.value;
      clearTimeout(t);
      t = setTimeout(function () { state.q = $.trim(v); refresh(!!state.q); }, 200);
    });
    $("#homeSearch").on("submit", function (e) { e.preventDefault(); $(this).find("input").trigger("blur"); });
    $("#homeChips").on("click", "[data-filter]", function () { state.filter = $(this).data("filter"); refresh(true); });
    $("#showAll").on("click", function () { fitTo(matching()); });

    $list.on("click", ".cafe-card", function (e) {
      if ($(e.target).closest("[data-save]").length) return;
      var id = $(this).data("id");
      if (state.active === id) location.href = "cafe.html?id=" + encodeURIComponent(id); // second tap opens the café
      else select(id, "list");
    });
    $preview.on("click", ".preview-close", deselect);
    map.on("click", deselect);
    $(document).on("keydown", function (e) { if (e.key === "Escape") deselect(); });

    $(document).on("cafe:saved", function (e, id, on) {
      if (markers[id]) markers[id].setIcon(CF.pinIcon(on));
      if (state.active === id) setMarkerActive(id, true);
      if (state.filter === "saved") refresh(false);
    });
    $(window).on("resize", function () { syncSheetHeight(); map.invalidateSize(); });

    /* ---------- Start ---------- */
    renderChips();
    renderMarkers();
    syncSheetHeight();
    var initial = CF.param("cafe");
    if (initial && CF.byId(initial)) {
      renderList();
      setTimeout(function () { select(initial, "url"); }, 100);
    } else if (state.filter !== "all") {
      fitTo(matching(), true);
    } else {
      // Start on downtown, where most of the cafés are
      fitTo(CF.cafes.filter(function (c) { return c.lat > 43.64 && c.lat < 43.675 && c.lng > -79.43 && c.lng < -79.37; }), true);
    }
  });
})(jQuery);
