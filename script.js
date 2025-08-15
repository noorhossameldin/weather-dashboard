// Fresh start implementation: clean, minimal, feature-complete
(() => {
	let API_KEY = localStorage.getItem('owm_api_key') || '';
	const cards = document.getElementById('cards');
	const loading = document.getElementById('loading');
	const notice = document.getElementById('notice');

	const state = { cities: [] };

	function showNotice(msg, kind = 'notice') {
		notice.textContent = msg;
		notice.className = `${kind}`;
		if (!msg) notice.classList.add('hidden'); else notice.classList.remove('hidden');
	}

	function ensureKeyOrPrompt() {
		if (!API_KEY) {
			showNotice('No API key set. Click the key button (🔑) to add your OpenWeather API key.', 'notice');
			return false;
		}
		showNotice('');
		return true;
	}

	async function fetchJSON(url) {
		const res = await fetch(url);
		if (!res.ok) throw new Error(`HTTP ${res.status}`);
		return res.json();
	}

	function addCity(name) {
		const normalized = name.trim();
		if (!normalized) return;
		if (state.cities.some(c => c.toLowerCase() === normalized.toLowerCase())) return;
		state.cities.push(normalized);
		render();
	}

	function removeCity(name) {
		state.cities = state.cities.filter(c => c.toLowerCase() !== name.toLowerCase());
		render();
	}

	async function getCurrent(city) {
		if (!ensureKeyOrPrompt()) throw new Error('Missing API key');
		return fetchJSON(`https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(city)}&appid=${API_KEY}&units=metric`);
	}

	async function getForecast(city) {
		if (!ensureKeyOrPrompt()) throw new Error('Missing API key');
		return fetchJSON(`https://api.openweathermap.org/data/2.5/forecast?q=${encodeURIComponent(city)}&appid=${API_KEY}&units=metric`);
	}

	function skeleton(city) {
		const el = document.createElement('div');
		el.className = 'card';
		el.innerHTML = `
			<div class="top">
				<h2>${city}</h2>
				<button data-remove="${city}">Remove</button>
			</div>
			<div class="muted">Loading…</div>
		`;
		return el;
	}

	function pickThreeDays(list) {
		const byDate = {};
		for (const item of list) {
			const d = new Date(item.dt_txt);
			const key = d.toDateString();
			(byDate[key] ||= []).push(item);
		}
		const keys = Object.keys(byDate).slice(1, 4); // next 3 distinct days
		return keys.map(k => {
			let chosen = byDate[k][0];
			let min = Infinity;
			for (const it of byDate[k]) {
				const h = new Date(it.dt_txt).getHours();
				const diff = Math.abs(12 - h);
				if (diff < min) { min = diff; chosen = it; }
			}
			return {
				label: k,
				icon: chosen.weather[0].icon,
				desc: chosen.weather[0].description,
				temp: Math.round(chosen.main.temp)
			};
		});
	}

	async function renderCard(city) {
		const card = skeleton(city);
		cards.appendChild(card);
		try {
			const [cur, fc] = await Promise.all([getCurrent(city), getForecast(city)]);
			if (!cur || cur.cod !== 200) {
				card.innerHTML = `<div class="danger">${cur && cur.message ? cur.message : 'City not found'}</div>`;
				return;
			}
			const current = {
				icon: cur.weather[0].icon,
				desc: cur.weather[0].description,
				temp: Math.round(cur.main.temp)
			};
			const days = Array.isArray(fc?.list) ? pickThreeDays(fc.list) : [];
			card.innerHTML = `
				<div class="top">
					<h2>${cur.name}</h2>
					<button data-remove="${city}">Remove</button>
				</div>
				<div>
					<img src="https://openweathermap.org/img/wn/${current.icon}@2x.png" alt="icon">
					<div>${current.desc}</div>
					<div>🌡 ${current.temp}°C</div>
				</div>
				<h3>3-Day Forecast</h3>
				<div class="forecast">
					${days.map(d => `
						<div class="day">
							<div>${d.label}</div>
							<img src="https://openweathermap.org/img/wn/${d.icon}@2x.png" alt="icon">
							<div>${d.desc}</div>
							<div>🌡 ${d.temp}°C</div>
						</div>
					`).join('')}
				</div>
			`;
		} catch (err) {
			card.innerHTML = `<div class="danger">${err?.message || 'Error fetching data'}</div>`;
		}
	}

	function render() {
		cards.innerHTML = '';
		loading.classList.toggle('hidden', state.cities.length === 0);
		Promise.all(state.cities.map(renderCard)).finally(() => loading.classList.add('hidden'));
	}

	// Controls
	document.getElementById('addBtn').addEventListener('click', () => {
		const input = document.getElementById('cityInput');
		const raw = input.value.trim();
		if (!raw) return;
		raw.split(',').map(s => s.trim()).filter(Boolean).forEach(addCity);
		input.value = '';
	});
	
	document.getElementById('cityInput').addEventListener('keydown', (e) => {
		if (e.key === 'Enter') document.getElementById('addBtn').click();
	});

	document.getElementById('keyBtn').addEventListener('click', () => {
		const existing = localStorage.getItem('owm_api_key') || '';
		const entered = prompt('Enter your OpenWeather API key:', existing);
		if (entered && entered.trim()) {
			API_KEY = entered.trim();
			localStorage.setItem('owm_api_key', API_KEY);
			showNotice('API key saved. You can search for cities now.');
			setTimeout(() => showNotice(''), 2000);
		}
	});

	document.getElementById('geoBtn').addEventListener('click', () => {
		if (!navigator.geolocation) return;
		navigator.geolocation.getCurrentPosition(async (pos) => {
			try {
				const { latitude, longitude } = pos.coords;
				if (!ensureKeyOrPrompt()) return;
				const cur = await fetchJSON(`https://api.openweathermap.org/data/2.5/weather?lat=${latitude}&lon=${longitude}&appid=${API_KEY}&units=metric`);
				if (cur?.name) addCity(cur.name);
			} catch (e) {
				showNotice(e?.message || 'Failed to fetch your city', 'danger');
			}
		});
	});

	// Remove button delegation
	cards.addEventListener('click', (e) => {
		const btn = e.target.closest('button[data-remove]');
		if (!btn) return;
		removeCity(btn.getAttribute('data-remove'));
	});

	// Initial hint if no key
	ensureKeyOrPrompt();

	// Optional auto-refresh
	setInterval(() => {
		if (state.cities.length) render();
	}, 10 * 60 * 1000);
})();


