/* Today's weather from Open-Meteo, which needs no account or key. The place stays on this device. */
(function (root) {
  'use strict';
  const PLACE = 'alabaster_place', HELD = 'alabaster_weather';
  const { remember, recall } = root.Alabaster;
  const api = {
    place: () => recall(PLACE),
    async find(name) {
      const answer = await fetch('https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&name=' + encodeURIComponent(name));
      const found = answer.ok && ((await answer.json()).results || [])[0];
      if (!found) throw new Error('No place called ' + name);
      const place = { name: found.name, lat: found.latitude, lon: found.longitude };
      remember(PLACE, place);
      return place;
    },
    here: () => new Promise((yes, no) => navigator.geolocation
      ? navigator.geolocation.getCurrentPosition(at => {
        const place = { name: 'Here', lat: +at.coords.latitude.toFixed(2), lon: +at.coords.longitude.toFixed(2) };
        remember(PLACE, place); yes(place);
      }, () => no(new Error('This device would not say where it is')), { timeout: 8000 })
      : no(new Error('This device cannot say where it is'))),
    /** The hours you are likely to be out, 8 to 20: the coldest it will feel, and whether to expect rain. */
    async today() {
      const place = this.place();
      if (!place) return null;
      const held = recall(HELD);
      if (held && held.lat === place.lat && held.lon === place.lon && Date.now() - held.at < 45 * 6e4) return held;
      const answer = await fetch('https://api.open-meteo.com/v1/forecast?latitude=' + place.lat + '&longitude=' + place.lon +
        '&hourly=apparent_temperature,precipitation_probability,precipitation,snowfall&timezone=auto&forecast_days=1');
      if (!answer.ok) throw new Error('The forecast did not load');
      const day = summarise((await answer.json()).hourly);
      const out = Object.assign({ name: place.name, lat: place.lat, lon: place.lon, at: Date.now() }, day);
      remember(HELD, out);
      return out;
    }
  };
  function summarise(hourly) {
    const out = hourly.time.map((time, at) => at).filter(at => { const hour = +hourly.time[at].slice(11, 13); return hour >= 8 && hour <= 20; });
    const felt = out.map(at => hourly.apparent_temperature[at]).filter(value => value != null);
    const wet = out.some(at => (hourly.precipitation_probability[at] || 0) >= 45 && (hourly.precipitation[at] || 0) >= 0.1);
    return { low: Math.min(...felt), high: Math.max(...felt), feels: Math.min(...felt) * 0.6 + Math.max(...felt) * 0.4,
      rain: wet, snow: out.some(at => (hourly.snowfall[at] || 0) > 0) };
  }
  api.summarise = summarise;
  root.Weather = api;
})(window);
