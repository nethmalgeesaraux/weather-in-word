 const qs = (sel, el = document) => el.querySelector(sel);
    const cityInput = qs('#cityInput');
    const unitsSel = qs('#units');
    const statusEl = qs('#status');
    const currentEl = qs('#current');
    const forecastEl = qs('#forecast');
    const searchForm = qs('#searchForm');
    const geoBtn = qs('#geoBtn');

   
    let state = {
      units: localStorage.getItem('units') || 'metric', 
      lat: null,
      lon: null,
      label: ''
    };
    unitsSel.value = state.units;

    searchForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const q = cityInput.value.trim();
      if (!q) return;
      setStatus('Searching city...');
      try {
        const place = await geocodeCity(q);
        state.lat = place.latitude;
        state.lon = place.longitude;
        state.label = `${place.name}${place.admin1 ? ', ' + place.admin1 : ''}${place.country ? ', ' + place.country : ''}`;
        await loadWeather();
      } catch (err) {
        setStatus('City not found. Try another name.', true);
        hideSections();
      }
    });

    unitsSel.addEventListener('change', async () => {
      state.units = unitsSel.value;
      localStorage.setItem('units', state.units);
      if (state.lat && state.lon) {
        setStatus('Updating units…');
        await loadWeather();
      }
    });

    geoBtn.addEventListener('click', () => {
      if (!navigator.geolocation) {
        setStatus('Geolocation not supported in this browser.', true);
        return;
      }
      setStatus('Getting your location…');
      navigator.geolocation.getCurrentPosition(async (pos) => {
        state.lat = pos.coords.latitude;
        state.lon = pos.coords.longitude;
        state.label = 'Your location';
        await loadWeather();
      }, (err) => {
        setStatus('Could not get location permission.', true);
      }, { enableHighAccuracy: true, timeout: 8000 });
    });

    async function geocodeCity(name) {
      const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=1&language=en&format=json`;
      const res = await fetch(url);
      if (!res.ok) throw new Error('Geocoding failed');
      const data = await res.json();
      if (!data.results || data.results.length === 0) throw new Error('No results');
      return data.results[0];
    }

    async function loadWeather() {
      const tUnit = state.units === 'imperial' ? 'fahrenheit' : 'celsius';
      const wUnit = state.units === 'imperial' ? 'mph' : 'kmh';
      const url = new URL('https://api.open-meteo.com/v1/forecast');
      url.searchParams.set('latitude', state.lat);
      url.searchParams.set('longitude', state.lon);
      url.searchParams.set('timezone', 'auto');
      url.searchParams.set('current', 'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m');
      url.searchParams.set('daily', 'weather_code,temperature_2m_max,temperature_2m_min');
      url.searchParams.set('temperature_unit', tUnit);
      url.searchParams.set('wind_speed_unit', wUnit);
      url.searchParams.set('forecast_days', '5');

      try {
        setStatus('Loading weather…');
        const res = await fetch(url.toString());
        if (!res.ok) throw new Error('Weather fetch failed');
        const data = await res.json();
        renderCurrent(data);
        renderForecast(data);
        setStatus(`Showing weather for ${state.label}`);
      } catch (err) {
        setStatus('Could not load weather. Please try again.', true);
        hideSections();
      }
    }

    function renderCurrent(data) {
      const c = data.current;
      const units = state.units === 'imperial' ? 'F' : 'C';
      const { text, emoji } = wmoToDesc(c.weather_code, c.is_day === 1);
      currentEl.innerHTML = `
        <h2>${state.label}</h2>
        <div class="big">${Math.round(c.temperature_2m)}°${units}</div>
        <div>
          <div><span class="emoji">${emoji}</span>${text}</div>
          <div class="muted">Feels like ${Math.round(c.apparent_temperature)}°${units}</div>
        </div>
        <div class="meta" style="grid-column: 1 / -1;">
          <div>💨 Wind: ${Math.round(c.wind_speed_10m)} ${state.units === 'imperial' ? 'mph' : 'km/h'}</div>
          <div>💧 Humidity: ${c.relative_humidity_2m}%</div>
        </div>
      `;
      currentEl.classList.remove('hidden');
    }

    function renderForecast(data) {
      const d = data.daily;
      const units = state.units === 'imperial' ? 'F' : 'C';
      const days = d.time.length;
      let html = '';
      for (let i = 0; i < days; i++) {
        const date = new Date(d.time[i]);
        const dayName = date.toLocaleDateString(undefined, { weekday: 'short' });
        const max = Math.round(d.temperature_2m_max[i]);
        const min = Math.round(d.temperature_2m_min[i]);
        const { text, emoji } = wmoToDesc(d.weather_code[i], true);
        html += `
          <div class="day">
            <div class="dt">${dayName}</div>
            <div class="ico">${emoji}</div>
            <div class="t">${max}°/${min}° ${units}</div>
            <div class="muted" style="font-size:13px">${text}</div>
          </div>
        `;
      }
      forecastEl.innerHTML = html;
      forecastEl.classList.remove('hidden');
    }

    function hideSections() {
      currentEl.classList.add('hidden');
      forecastEl.classList.add('hidden');
    }

    function setStatus(msg, isError = false) {
      statusEl.textContent = msg;
      statusEl.style.color = isError ? 'var(--bad)' : 'var(--muted)';
    }

    function wmoToDesc(code, isDay = true) {
      
      const sun = '☀️', moon = '🌙', mostly = '🌤️', partly = '⛅️', cloud = '☁️';
      const rain = '🌧️', shower = '🌦️', thunder = '⛈️', snow = '❄️', fog = '🌫️';
      let text = 'Unknown', emoji = '🌈';
      if (code === 0) { text = isDay ? 'Sunny' : 'Clear'; emoji = isDay ? sun : moon; }
      else if (code === 1) { text = 'Mostly clear'; emoji = isDay ? mostly : moon; }
      else if (code === 2) { text = 'Partly cloudy'; emoji = partly; }
      else if (code === 3) { text = 'Overcast'; emoji = cloud; }
      else if (code === 45 || code === 48) { text = 'Fog'; emoji = fog; }
      else if ([51,53,55].includes(code)) { text = 'Drizzle'; emoji = shower; }
      else if ([56,57].includes(code)) { text = 'Freezing drizzle'; emoji = shower; }
      else if ([61,63,65].includes(code)) { text = 'Rain'; emoji = rain; }
      else if ([66,67].includes(code)) { text = 'Freezing rain'; emoji = rain; }
      else if ([71,73,75,77].includes(code)) { text = 'Snow'; emoji = snow; }
      else if ([80,81,82].includes(code)) { text = 'Showers'; emoji = shower; }
      else if ([85,86].includes(code)) { text = 'Snow showers'; emoji = snow; }
      else if (code === 95) { text = 'Thunderstorm'; emoji = thunder; }
      else if (code === 96 || code === 99) { text = 'Severe thunderstorm'; emoji = thunder; }
      return { text, emoji };
    }

  
    (async function init() {
      const savedUnits = localStorage.getItem('units');
      if (savedUnits) unitsSel.value = savedUnits;
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(async (pos) => {
          state.lat = pos.coords.latitude;
          state.lon = pos.coords.longitude;
          state.label = 'Your location';
          await loadWeather();
        }, () => {}, { maximumAge: 600000, timeout: 3000 });
      }
    })();