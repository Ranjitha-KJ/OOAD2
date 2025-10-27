(function () {
	const routes = {
		home: renderHome,
		login: renderLogin,
		auth: renderAuthChooser,
		user: renderUserAuth,
		builder: renderBuilder,
		take: renderTake,
		results: renderResults,
		elections: renderElectionsBuilder,
		vote: renderElectionVote,
		results_elections: renderElectionResults,
	};

	// --- Data layer (localStorage)
	const STORAGE_KEYS = {
		SURVEYS: 'surveys:v1',
		RESPONSES: 'responses:v1',
		ADMIN: 'auth:admin:v1',
		LAST_SURVEY: 'ui:lastSurveyId',
		USERS: 'auth:users:v1',
		USER_SESSION: 'auth:user:session:v1',
		VOTES: 'votes:all:v1',
		VOTED_SURVEYS: 'votes:client:v1',
		ELECTIONS: 'elections:v1',
		ELECTION_VOTES: 'elections:votes:v1',
		ELECTION_VOTED_USERS: 'elections:voted:users:v1',
	};

	function loadJson(key, fallback) {
		try {
			const raw = localStorage.getItem(key);
			return raw ? JSON.parse(raw) : fallback;
		} catch (e) {
			console.warn('Failed to parse storage for', key, e);
			return fallback;
		}
	}

	function saveJson(key, value) {
		localStorage.setItem(key, JSON.stringify(value));
	}

	function generateId(prefix) {
		return `${prefix}_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;
	}

	function getAllSurveys() {
		return loadJson(STORAGE_KEYS.SURVEYS, []);
	}

	function saveSurvey(survey) {
		const surveys = getAllSurveys();
		const idx = surveys.findIndex(s => s.id === survey.id);
		if (idx >= 0) surveys[idx] = survey; else surveys.push(survey);
		saveJson(STORAGE_KEYS.SURVEYS, surveys);
	}

	function deleteSurveyById(id) {
		const surveys = getAllSurveys().filter(s => s.id !== id);
		saveJson(STORAGE_KEYS.SURVEYS, surveys);
		// also remove responses for this survey
		const responses = getAllResponses().filter(r => r.surveyId !== id);
		saveJson(STORAGE_KEYS.RESPONSES, responses);
	}

	function getSurveyById(id) {
		return getAllSurveys().find(s => s.id === id) || null;
	}

	function getAllResponses() {
		return loadJson(STORAGE_KEYS.RESPONSES, []);
	}

	function saveResponse(response) {
		const responses = getAllResponses();
		responses.push(response);
		saveJson(STORAGE_KEYS.RESPONSES, responses);
	}

	function getResponsesForSurvey(surveyId) {
		return getAllResponses().filter(r => r.surveyId === surveyId);
	}

	// --- Elections data layer
	function getAllElections() {
		return loadJson(STORAGE_KEYS.ELECTIONS, []);
	}

	function saveElection(election) {
		const elections = getAllElections();
		const idx = elections.findIndex(e => e.id === election.id);
		if (idx >= 0) elections[idx] = election; else elections.push(election);
		saveJson(STORAGE_KEYS.ELECTIONS, elections);
	}

	function deleteElectionById(id) {
		const elections = getAllElections().filter(e => e.id !== id);
		saveJson(STORAGE_KEYS.ELECTIONS, elections);
		// also remove votes for this election
		const votes = getElectionVotesMap();
		delete votes[id];
		saveElectionVotesMap(votes);
	}

	function getElectionById(id) {
		return getAllElections().find(e => e.id === id) || null;
	}

	function createEmptyElection() {
		return { id: generateId('elex'), title: '', description: '', candidates: [], createdAt: Date.now(), updatedAt: Date.now() };
	}

	// votes per election: { [electionId]: { [candidateId]: number } }
	function getElectionVotesMap() {
		return loadJson(STORAGE_KEYS.ELECTION_VOTES, {});
	}

	function saveElectionVotesMap(map) {
		saveJson(STORAGE_KEYS.ELECTION_VOTES, map);
	}

	function getElectionVotes(electionId) {
		const map = getElectionVotesMap();
		return map[electionId] || {};
	}

	function recordElectionVote(electionId, candidateId, voterKey) {
		if (hasUserVotedInElection(electionId, voterKey)) { toast('You already voted in this election'); return false; }
		const map = getElectionVotesMap();
		map[electionId] ||= {};
		map[electionId][candidateId] = (map[electionId][candidateId] || 0) + 1;
		saveElectionVotesMap(map);
		markUserVotedInElection(electionId, voterKey);
		return true;
	}

	function getElectionVotedUsersMap() {
		return loadJson(STORAGE_KEYS.ELECTION_VOTED_USERS, {});
	}

	function saveElectionVotedUsersMap(map) {
		saveJson(STORAGE_KEYS.ELECTION_VOTED_USERS, map);
	}

	function getVoterKey() {
	// Require user login to vote in elections
	const sess = getUserSession();
	return sess?.userId || null;
	}

	function persistDeviceId() {
		const id = generateId('dev');
		localStorage.setItem('device:id', id);
		return id;
	}

	function hasUserVotedInElection(electionId, voterKey) {
		const map = getElectionVotedUsersMap();
		return Boolean(map[electionId]?.[voterKey]);
	}

	function markUserVotedInElection(electionId, voterKey) {
		const map = getElectionVotedUsersMap();
		map[electionId] ||= {};
		map[electionId][voterKey] = true;
		saveElectionVotedUsersMap(map);
	}

	// --- Voting (per-survey)
	function getVotesMap() {
		return loadJson(STORAGE_KEYS.VOTES, {});
	}

	function setVotesMap(map) {
		saveJson(STORAGE_KEYS.VOTES, map);
	}

	function getVotesForSurvey(surveyId) {
		const map = getVotesMap();
		return map[surveyId] || 0;
	}

	function getClientVotedSet() {
		const list = loadJson(STORAGE_KEYS.VOTED_SURVEYS, []);
		return new Set(Array.isArray(list) ? list : []);
	}

	function setClientVotedSet(set) {
		saveJson(STORAGE_KEYS.VOTED_SURVEYS, Array.from(set));
	}

	function hasClientVoted(surveyId) {
		return getClientVotedSet().has(surveyId);
	}

	function addVote(surveyId) {
		if (hasClientVoted(surveyId)) { toast('You already voted'); return; }
		const map = getVotesMap();
		map[surveyId] = (map[surveyId] || 0) + 1;
		setVotesMap(map);
		const voted = getClientVotedSet();
		voted.add(surveyId);
		setClientVotedSet(voted);
		toast('Thanks for your vote');
		render();
	}

	// --- Router
	function parseHash() {
		const hash = location.hash.replace(/^#\//, '');
		const [path, queryString = ''] = hash.split('?');
		const params = Object.fromEntries(new URLSearchParams(queryString));
		return { path: path || 'home', params };
	}

	function navigate(path) {
		location.hash = `#/${path}`;
	}

	function render() {
		const { path, params } = parseHash();
		const fn = routes[path] || routes.builder;
		const root = document.getElementById('app-root');
		root.innerHTML = '';
		// guard protected routes
		if ((path === 'builder' || path === 'results') && !isAuthenticated()) {
			navigate('login');
			updateActiveNav('login');
			renderLogin(root, params);
			return;
		}
		fn(root, params);
		updateActiveNav(path);
	}
	function updateActiveNav(path) {
		const links = document.querySelectorAll('.nav-link');
		links.forEach(a => {
			const target = (a.getAttribute('href') || '').replace('#/', '');
			if (target && path && target.split('?')[0] === path) a.classList.add('active'); else a.classList.remove('active');
		});

		// auth actions
		const actions = document.getElementById('auth-actions');
		if (actions) {
			actions.innerHTML = '';
			// Admin controls
			if (isAuthenticated()) {
				actions.appendChild(button('Admin Logout', 'ghost', () => logout()));
			} else {
				actions.appendChild(button('Admin Login', 'ghost', () => navigate('login')));
			}
			// User controls
			if (isUserLoggedIn()) {
				const sess = getUserSession();
				actions.appendChild(button(`User: ${sess?.username||'user'}`, 'ghost', () => {}));
				actions.appendChild(button('Logout', 'ghost', () => userLogout()));
			} else {
				actions.appendChild(button('User Login', 'ghost', () => navigate('user')));
			}
		}
	}

	function renderHome(root) {
		const cta = el('div', { class: 'cta' }, [
			button('Create a survey', 'primary', () => navigate('builder')),
			button('View results', 'ghost', () => navigate('results')),
		]);
		const hero = el('section', { class: 'hero' }, [
			el('div', { class: 'hero-card' }, [
				el('h1', {}, ['Professional Surveys, Instantly.']),
				el('p', {}, ['Design surveys, collect responses, and visualize insights — all in your browser.']),
				cta
			])
		]);
		root.appendChild(hero);
		root.appendChild(panel('Quick actions', [
			divRow([
				button('New survey', 'primary', () => navigate('builder')),
				button('Take a survey', 'ghost', () => navigate('take')),
				button('See results', 'ghost', () => navigate('results')),
			])
		]));
	}

	function renderAuthChooser(root) {
		const hero = el('section', { class: 'hero' }, [
			el('div', { class: 'hero-card' }, [
				el('h1', {}, ['Welcome to SurveyBuilder']),
				el('p', {}, ['Create surveys, collect responses, and view insights — fast.']),
				divRow([
					button('Admin Login', 'primary', () => navigate('login')),
					button('User Login', 'ghost', () => navigate('user?mode=login')),
					button('User Register', 'ghost', () => navigate('user?mode=register')),
					button('Elections', 'ghost', () => navigate('elections')),
				])
			])
		]);
		root.appendChild(hero);
		root.appendChild(panel('Quick links', [
			divRow([
				button('Create a survey', 'primary', () => navigate('builder')),
				button('Take a survey', 'ghost', () => navigate('take')),
				button('View results', 'ghost', () => navigate('results')),
			])
		]));
	}

	// --- Auth
	function isAuthenticated() {
		return Boolean(loadJson(STORAGE_KEYS.ADMIN, null)?.loggedIn === true);
	}

	function getAdminRecord() { return loadJson(STORAGE_KEYS.ADMIN, null); }
	function setAdminRecord(rec) { saveJson(STORAGE_KEYS.ADMIN, rec); }

	function logout() {
		const rec = getAdminRecord();
		if (rec) { rec.loggedIn = false; setAdminRecord(rec); }
		toast('Logged out');
		navigate('home');
	}

	function renderLogin(root) {
		const existing = getAdminRecord();
		const isSetup = Boolean(existing && existing.passwordHash);
		const panelTitle = isSetup ? 'Admin Login' : 'Set up Admin';
		const usernameDefault = existing?.username || 'admin';
		const state = { username: usernameDefault, password: '' };

		const form = panel(panelTitle, [
			formField('Username', inputText(state.username, v => state.username = v, { placeholder: 'Username', autocomplete: 'username' })),
			formField(isSetup ? 'Password' : 'Create password', inputText('', v => state.password = v, { placeholder: 'Password', type: 'password', autocomplete: isSetup ? 'current-password' : 'new-password' })),
			divRow([
				button(isSetup ? 'Login' : 'Create admin', 'primary', () => onSubmit()),
				button('User Login', 'ghost', () => navigate('user?mode=login')),
				button('User Register', 'ghost', () => navigate('user?mode=register')),
				button('Cancel', 'ghost', () => navigate('home')),
			])
		]);
		const wrapper = el('div', { class: 'auth-box' }, [form, el('div', { class: 'muted', style: 'margin-top:8px;' }, [isSetup ? 'Access required for Builder and Results.' : 'First-time setup. This protects Builder and Results.'])]);
		root.appendChild(wrapper);

		function onSubmit() {
			if (!state.username.trim() || !state.password.trim()) { toast('Enter username and password', { variant: 'error' }); return; }
			if (!isSetup) {
				setAdminRecord({ username: state.username.trim(), passwordHash: simpleHash(state.password), loggedIn: true });
				toast('Admin created');
				navigate('builder');
				return;
			}
			const rec = getAdminRecord();
			if (rec && rec.username === state.username.trim() && rec.passwordHash === simpleHash(state.password)) {
				rec.loggedIn = true; setAdminRecord(rec); toast('Welcome back'); navigate('builder');
			} else {
				toast('Invalid credentials', { variant: 'error' });
			}
		}
	}

	function simpleHash(str) {
		let h = 2166136261 >>> 0; // FNV-1a 32-bit (simple)
		for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
		return (h >>> 0).toString(16);
	}

	// --- User Auth (respondents)
	function getUsers() { return loadJson(STORAGE_KEYS.USERS, []); }
	function setUsers(users) { saveJson(STORAGE_KEYS.USERS, users); }
	function getUserSession() { return loadJson(STORAGE_KEYS.USER_SESSION, null); }
	function setUserSession(sess) { saveJson(STORAGE_KEYS.USER_SESSION, sess); }
	function isUserLoggedIn() { return Boolean(getUserSession()?.loggedIn); }
	function userLogout() { setUserSession({ loggedIn: false }); toast('Logged out'); render(); }

	function renderUserAuth(root, params) {
		const mode = (params.mode === 'register') ? 'register' : 'login';
		const redirect = params.redirect || '';
		const state = { username: '', password: '', mode };

		const form = panel(`User ${state.mode === 'register' ? 'Register' : 'Login'}`, [
			divRow([
				button('Login', state.mode === 'login' ? 'primary' : 'ghost', () => navigate(`user?mode=login${redirect?`&redirect=${encodeURIComponent(redirect)}`:''}`)),
				button('Register', state.mode === 'register' ? 'primary' : 'ghost', () => navigate(`user?mode=register${redirect?`&redirect=${encodeURIComponent(redirect)}`:''}`)),
			]),
			formField('Username', inputText(state.username, v => state.username = v, { placeholder: 'Username', autocomplete: 'username' })),
			formField('Password', inputText('', v => state.password = v, { placeholder: 'Password', type: 'password', autocomplete: state.mode === 'register' ? 'new-password' : 'current-password' })),
			divRow([
				button(state.mode === 'register' ? 'Create account' : 'Login', 'success', () => onSubmit()),
				button('Cancel', 'ghost', () => navigate('home')),
			])
		]);
		const wrapper = el('div', { class: 'auth-box' }, [form, el('div', { class: 'muted', style: 'margin-top:8px;' }, ['Login is required before submitting responses.'])]);
		root.appendChild(wrapper);

		function onSubmit() {
			const u = state.username.trim(); const p = state.password.trim();
			if (!u || !p) { toast('Enter username and password', { variant: 'error' }); return; }
			const users = getUsers();
			if (state.mode === 'register') {
				if (users.some(x => x.username.toLowerCase() === u.toLowerCase())) { toast('Username already exists', { variant: 'error' }); return; }
				const user = { id: generateId('user'), username: u, passwordHash: simpleHash(p), createdAt: Date.now() };
				setUsers(users.concat(user));
				setUserSession({ userId: user.id, username: user.username, loggedIn: true });
				toast('Account created');
				if (redirect) navigate(redirect.replace(/^#\//,'').length?redirect:`take`); else navigate('take');
				return;
			}
			const match = users.find(x => x.username === u && x.passwordHash === simpleHash(p));
			if (!match) { toast('Invalid credentials', { variant: 'error' }); return; }
			setUserSession({ userId: match.id, username: match.username, loggedIn: true });
			toast('Welcome');
			if (redirect) navigate(redirect); else navigate('take');
		}
	}

	window.addEventListener('hashchange', render);
	window.addEventListener('DOMContentLoaded', () => {
		// On first load without a route, show the Auth chooser (Admin/User)
		const noRoute = !location.hash || location.hash === '#' || location.hash === '#/'
		if (noRoute) { navigate('auth'); }
		render();
	});
// --- Elections UI
function renderElectionsBuilder(root) {
	// Ensure auth
	if (!isAuthenticated()) { navigate('login'); updateActiveNav('login'); renderLogin(root, {}); return; }
	root.innerHTML = '';
	const elections = getAllElections().sort((a,b)=> (b.updatedAt||b.createdAt||0) - (a.updatedAt||a.createdAt||0));
	const state = { current: elections[0] ? structuredClone(getElectionById(elections[0].id)) : createEmptyElection() };
	root.appendChild(el('div', { class: 'grid' }, [
		el('div', { class: 'grid-6' }, [
			panel('Create / Edit Election', [
				formField('Title', inputText(state.current.title, v => state.current.title = v)),
				formField('Description', textarea(state.current.description, v => state.current.description = v)),
				sectionTitle('Candidates'),
				candidateList(state),
				divRow([
					button('Save election', 'success', () => onSaveElection(state)),
					button('New election', 'ghost', () => { state.current = createEmptyElection(); saveElection(state.current); toast('Election created'); renderElectionsBuilder(root); })
				])
			])
		]),
		el('div', { class: 'grid-6' }, [
			panel(`Your Elections (${elections.length})`, [
				...elections.map(e => electionCard(e, () => { state.current = structuredClone(getElectionById(e.id)); rerender(); }, () => onDuplicateElection(e), () => onDeleteElection(e))),
				!elections.length ? el('div', { class: 'emptystate' }, ['No elections yet. Create one on the left.']) : null,
			])
		])
	]));

	function rerender() { renderElectionsBuilder(root); }

	function onSaveElection(stateObj) {
		if (!stateObj.current.title.trim()) { alert('Please enter an election title.'); return; }
		if (!stateObj.current.candidates.length) { alert('Add at least one candidate.'); return; }
		stateObj.current.updatedAt = Date.now();
		saveElection(stateObj.current);
		toast('Election saved');
		rerender();
	}

	function onDuplicateElection(e) {
		const copy = structuredClone(e);
		copy.id = generateId('elex');
		copy.title = e.title ? `Copy of ${e.title}` : 'Copy';
		copy.createdAt = Date.now();
		copy.updatedAt = Date.now();
		saveElection(copy);
		toast('Election duplicated');
		rerender();
	}

	function onDeleteElection(e) {
		if (!confirm('Delete this election and its votes?')) return;
		deleteElectionById(e.id);
		toast('Election deleted');
		rerender();
	}
}

function candidateList(state) {
	const container = el('div');
	(state.current.candidates||[]).forEach(c => container.appendChild(candidateRow(c)));
	container.appendChild(button('Add candidate', 'ghost', () => {
		const c = { id: generateId('cand'), name: `Candidate ${state.current.candidates.length + 1}` };
		state.current.candidates.push(c);
		state.current.updatedAt = Date.now();
		saveElection(state.current);
		container.insertBefore(candidateRow(c), container.lastChild);
		toast('Candidate added');
	}));
	return container;

	function candidateRow(c) {
		const row = el('div', { class: 'option-item' }, [
			inputText(c.name, v => { c.name = v; state.current.updatedAt = Date.now(); saveElection(state.current); }),
			button('Remove', 'ghost', () => {
				state.current.candidates = state.current.candidates.filter(x => x.id !== c.id);
				state.current.updatedAt = Date.now();
				saveElection(state.current);
				row.remove();
				toast('Candidate removed');
			})
		]);
		return row;
	}
}

function electionCard(e, onOpen, onDuplicate, onDelete) {
	const votes = getElectionVotes(e.id);
	const total = Object.values(votes).reduce((a,b)=>a+b,0);
	return el('div', { class: 'question' }, [
		el('div', { class: 'section-title' }, [e.title || '(Untitled)']),
		el('div', { style: 'color:#aab0c6;margin-bottom:8px;' }, [e.description || 'No description']),
		el('div', { class: 'pill' }, [`Created: ${new Date(e.createdAt).toLocaleString()} · Updated: ${new Date(e.updatedAt||e.createdAt).toLocaleString()} · Votes: ${total}`]),
		divRow([
			button('Open', 'ghost', onOpen),
			button('Duplicate', 'ghost', onDuplicate),
			button('Delete', 'danger', onDelete),
			button('Vote', 'primary', () => navigate(`vote?id=${e.id}`)),
			button('Results', 'ghost', () => navigate(`results_elections?id=${e.id}`)),
		])
	]);
}

function renderElectionVote(root, params) {
	const election = params.id ? getElectionById(params.id) : null;
	if (!election) {
		const list = getAllElections();
		root.appendChild(panel('Choose an election to vote', [
			...list.map(e => el('div', { class: 'question' }, [
				el('div', { class: 'section-title' }, [e.title]),
				el('div', { style: 'color:#aab0c6;margin-bottom:8px;' }, [e.description || 'No description']),
				button('Open', 'primary', () => navigate(`vote?id=${e.id}`))
			]))
		]));
		return;
	}
	const voterKey = getVoterKey();
	if (!voterKey) { toast('Login required to vote'); navigate(`user?mode=login&redirect=${encodeURIComponent(`vote?id=${election.id}`)}`); return; }
	const already = hasUserVotedInElection(election.id, voterKey);
	const panelNode = panel(election.title, [
		el('div', { class: 'pill' }, [`Candidates: ${election.candidates.length}`]),
		el('div', { style: 'margin:10px 0;color:#aab0c6;' }, [election.description || '']),
		divRow([
			button('🔊 Read candidates', 'ghost', () => {
				const list = election.candidates.map((c, i) => `Candidate ${i+1}: ${c.name || ''}`).join('. ');
				speak(`${election.title}. ${list}. Say candidate number to vote.`);
			}),
			button('⏹ Stop', 'ghost', () => stopSpeaking())
		]),
		divRow([
            button('🎙️ Speak candidate', 'ghost', async () => {
                if (already) { toast('You already voted in this election'); return; }
                if (!canUseSpeechRecognition()) { toast('Speech not supported in this browser'); return; }
                const idxs = await recognizeIndices(election.candidates.length, 'Say candidate number');
                if (!idxs.length) { toast('No matching candidate'); return; }
                const idx = idxs[0];
                const c = election.candidates[idx-1];
                if (!c) { toast('No matching candidate'); return; }
                onVote(c.id);
            })
		]),
		...election.candidates.map(c => el('div', { class: 'option-item' }, [
			el('div', { class: 'code', style: 'flex:1;' }, [c.name]),
			button(already ? 'Voted' : 'Vote', already ? 'ghost' : 'success', () => onVote(c.id))
		]))
	]);
	root.appendChild(panelNode);

	function onVote(candidateId) {
		const voter = getVoterKey();
		if (!voter) { toast('Login required to vote'); navigate(`user?mode=login&redirect=${encodeURIComponent(`vote?id=${election.id}`)}`); return; }
		if (recordElectionVote(election.id, candidateId, voter)) {
			toast('Vote recorded');
			renderElectionVote(root, params);
		}
	}
}

function renderElectionResults(root, params) {
	const electionId = params.id;
	const list = getAllElections();
	if (!electionId) {
		root.appendChild(panel('Select an election to view results', [
			...list.map(e => el('div', { class: 'question' }, [
				el('div', { class: 'section-title' }, [e.title]),
				button('View results', 'primary', () => navigate(`results_elections?id=${e.id}`))
			]))
		]));
		return;
	}
	const election = getElectionById(electionId);
	if (!election) { root.appendChild(el('div', { class: 'emptystate' }, ['Election not found.'])); return; }
	const voteCounts = getElectionVotes(electionId);
	root.appendChild(panel(`${election.title} — Results`, [
		el('div', { class: 'pill' }, [`Total votes: ${Object.values(voteCounts).reduce((a,b)=>a+b,0)}`]),
		el('div', { class: 'question' }, [
			el('div', { class: 'section-title' }, ['Candidates']),
			...(election.candidates.length ? election.candidates.map(c => el('div', { class: 'option-item' }, [
				el('div', { class: 'code' }, [c.name || '' ]),
				el('div', { class: 'muted' }, [String(voteCounts[c.id] || 0)])
			])) : [el('div', { class: 'emptystate' }, ['No candidates.'])])
		]),
		(() => {
			const labels = election.candidates.map(c => c.name);
			const data = election.candidates.map(c => voteCounts[c.id] || 0);
			const canvasId = generateId('chart');
			const canvas = el('canvas', { id: canvasId, width: 400, height: 240 });
			queueMicrotask(() => new Chart(document.getElementById(canvasId), {
				type: 'bar',
				data: { labels, datasets: [{ label: 'Votes', data, backgroundColor: '#6ea8fe' }] },
				options: { scales: { y: { beginAtZero: true, ticks: { precision: 0, stepSize: 1, callback: (v) => Number.isInteger(v) ? v : '' } } }, plugins: { legend: { display: false } } }
			}));
			return canvas;
		})()
	]));
}

	// --- Views
	function renderBuilder(root) {
		// Ensure idempotent render when called directly
		if (root && root.innerHTML != null) { root.innerHTML = ''; }
		const surveys = getAllSurveys().sort((a,b)=> (b.updatedAt||b.createdAt||0) - (a.updatedAt||a.createdAt||0));
		const lastId = loadJson(STORAGE_KEYS.LAST_SURVEY, null);
		const selectedId = (lastId && getSurveyById(lastId)) ? lastId : (surveys[0]?.id || null);
		const state = {
			current: selectedId ? structuredClone(getSurveyById(selectedId)) : createEmptySurvey(),
		};

		root.appendChild(el('div', { class: 'grid' }, [
			el('div', { class: 'grid-6' }, [
				panel('Create / Edit Survey', [
					formField('Title', inputText(state.current.title, v => state.current.title = v)),
					formField('Description', textarea(state.current.description, v => state.current.description = v)),
					sectionTitle('Questions'),
					questionList(state),
					divRow([
						button('Add radio', 'primary', () => addQuestion(state, 'single')),
						button('Add checkbox', 'ghost', () => addQuestion(state, 'multiple')),
						button('Add short text', 'ghost', () => addQuestion(state, 'text')),
						button('Add rating', 'ghost', () => addQuestion(state, 'rating')),
					]),
					divRow([
						button('Save survey', 'success', () => onSaveSurvey(state)),
						button('New survey', 'ghost', () => {
							state.current = createEmptySurvey();
							saveSurvey(state.current);
							saveJson(STORAGE_KEYS.LAST_SURVEY, state.current.id);
							toast('New survey created');
							renderBuilder(root);
						}),
					]),
				]),
			]),
			el('div', { class: 'grid-6' }, [
				panel(`Your Surveys (${surveys.length})`, [
					...surveys.map(s => surveyHistoryCard(s, () => { saveJson(STORAGE_KEYS.LAST_SURVEY, s.id); state.current = structuredClone(getSurveyById(s.id)); rerender(); }, () => onDuplicateSurvey(s), () => onDeleteSurvey(s))),
					!surveys.length ? el('div', { class: 'emptystate' }, ['No surveys yet. Create one on the left.']) : null,
				]),
			]),
		]));

		function rerender() { renderBuilder(root); }

		function onSaveSurvey(stateObj) {
			if (!stateObj.current.title.trim()) { alert('Please enter a survey title.'); return; }
			if (!stateObj.current.questions.length) { alert('Add at least one question.'); return; }
			stateObj.current.updatedAt = Date.now();
			saveSurvey(stateObj.current);
			toast('Survey saved');
			rerender();
		}

		function onDuplicateSurvey(s) {
			const copy = structuredClone(s);
			copy.id = generateId('survey');
			copy.title = s.title ? `Copy of ${s.title}` : 'Copy';
			copy.createdAt = Date.now();
			copy.updatedAt = Date.now();
			saveSurvey(copy);
			saveJson(STORAGE_KEYS.LAST_SURVEY, copy.id);
			toast('Survey duplicated');
			rerender();
		}

		function onDeleteSurvey(s) {
			if (!confirm('Delete this survey and its responses?')) return;
			deleteSurveyById(s.id);
			if (state.current?.id === s.id) { state.current = createEmptySurvey(); }
			saveJson(STORAGE_KEYS.LAST_SURVEY, null);
			toast('Survey deleted');
			rerender();
		}
	}

	function createEmptySurvey() {
		return { id: generateId('survey'), title: '', description: '', questions: [], createdAt: Date.now(), updatedAt: Date.now() };
	}

	function addQuestion(state, type = 'single') {
		// ensure survey has an id
		if (!state.current.id) { state.current.id = generateId('survey'); }
		const newQ = { id: generateId('q'), type, title: '', required: true, options: [{ id: generateId('opt'), label: '' }], scaleMax: 5 };
		if (type === 'text') { delete newQ.options; }
		if (type === 'rating') { newQ.scaleMax = 5; }
		state.current.questions.push(newQ);
		state.current.updatedAt = Date.now();
		saveSurvey(state.current);
		saveJson(STORAGE_KEYS.LAST_SURVEY, state.current.id);
		toast('Question added');
		renderBuilder(document.getElementById('app-root'));
	}

	function questionList(state) {
		const container = el('div');
		state.current.questions.forEach((q, idx) => {
			container.appendChild(questionEditor(state, q, idx));
		});
		return container;
	}

	function questionEditor(state, q, idx) {
		const container = el('div', { class: 'question' }, [
			el('div', { class: 'question-header' }, [
				inputText(q.title, v => q.title = v, { placeholder: `Question ${idx + 1}` }),
				select(q.type, v => {
					q.type = v;
					if (v === 'single' || v === 'multiple') { q.options ||= [{ id: generateId('opt'), label: '' }]; }
					if (v !== 'single' && v !== 'multiple') { delete q.options; }
					// persist and re-render so option UI updates for type change
					if (!state.current.id) { state.current.id = generateId('survey'); }
					state.current.updatedAt = Date.now();
					saveSurvey(state.current);
					saveJson(STORAGE_KEYS.LAST_SURVEY, state.current.id);
					renderBuilder(document.getElementById('app-root'));
				}, [
					{ value: 'single', label: 'Radio' },
					{ value: 'multiple', label: 'Checkbox' },
					{ value: 'text', label: 'Short text' },
					{ value: 'rating', label: 'Rating (1-5)' },
					{ value: 'file', label: 'File upload' },
					{ value: 'photo', label: 'Photo capture' },
				]),
				button('Delete', 'danger', () => {
					// Remove the question from state and persist
					state.current.questions = state.current.questions.filter(x => x.id !== q.id);
					if (!state.current.id) { state.current.id = generateId('survey'); }
					state.current.updatedAt = Date.now();
					saveSurvey(state.current);
					saveJson(STORAGE_KEYS.LAST_SURVEY, state.current.id);
					// Remove just this question block for immediate feedback
					if (container && container.parentNode) container.parentNode.removeChild(container);
					toast('Question deleted');
				}),
			]),
			el('div', {}, [
				labelEl('Required'),
				checkbox(q.required, v => q.required = v),
			]),
			visibilityEditor(state, q, idx),
			// Preview for short text
			q.type === 'text' ? el('div', {}, [
				labelEl('Preview'),
				el('input', { type: 'text', placeholder: 'Short answer', disabled: 'disabled' })
			]) : null,
			(q.type === 'single' || q.type === 'multiple') ? optionsEditor(q, state) : null,
			q.type === 'rating' ? ratingEditor(q) : null,
		]);
		return container;
	}

	function visibilityEditor(state, q, idx) {
		// Only allow conditions on earlier questions
		const earlier = state.current.questions.filter((x, i) => i < idx);
		if (!earlier.length) return el('div', {});
		const wrapper = el('div');
		wrapper.appendChild(sectionTitle('Visibility'));
		const modeSel = select(q.visibility?.type || 'always', v => { q.visibility = v === 'always' ? undefined : { type: v }; persist(); rerenderEditor(); }, [
			{ value: 'always', label: 'Always show' },
			{ value: 'optionEquals', label: 'Show when previous option is selected' },
			{ value: 'textFilled', label: 'Show when previous text is answered' },
		]);
		wrapper.appendChild(formField('Rule', modeSel));

		const dynamic = el('div');
		wrapper.appendChild(dynamic);

		function persist() {
			state.current.updatedAt = Date.now();
			saveSurvey(state.current);
		}

		function rerenderEditor() {
			dynamic.innerHTML = '';
			if (!q.visibility || q.visibility.type === 'always') return;
			if (q.visibility.type === 'optionEquals') {
				const eligible = earlier.filter(e => e.type === 'single' || e.type === 'multiple');
				if (!eligible.length) { dynamic.appendChild(el('div', { class: 'muted' }, ['No previous radio/checkbox questions'])); return; }
				const targetQId = q.visibility.questionId && eligible.some(e => e.id === q.visibility.questionId) ? q.visibility.questionId : eligible[0].id;
				q.visibility.questionId = targetQId;
				const qSel = select(targetQId, v => { q.visibility.questionId = v; q.visibility.optionId = undefined; persist(); rerenderEditor(); }, eligible.map(e => ({ value: e.id, label: e.title || '(Untitled)' })));
				dynamic.appendChild(formField('Depends on', qSel));
				const target = eligible.find(e => e.id === q.visibility.questionId);
				const optId = q.visibility.optionId && target.options?.some(o => o.id === q.visibility.optionId) ? q.visibility.optionId : (target.options?.[0]?.id);
				q.visibility.optionId = optId;
				const oSel = select(optId || '', v => { q.visibility.optionId = v; persist(); }, (target.options||[]).map(o => ({ value: o.id, label: o.label })));
				dynamic.appendChild(formField('Option is selected', oSel));
			} else if (q.visibility.type === 'textFilled') {
				const eligible = earlier.filter(e => e.type === 'text');
				if (!eligible.length) { dynamic.appendChild(el('div', { class: 'muted' }, ['No previous short text questions'])); return; }
				const targetQId = q.visibility.questionId && eligible.some(e => e.id === q.visibility.questionId) ? q.visibility.questionId : eligible[0].id;
				q.visibility.questionId = targetQId;
				const qSel = select(targetQId, v => { q.visibility.questionId = v; persist(); }, eligible.map(e => ({ value: e.id, label: e.title || '(Untitled)' })));
				dynamic.appendChild(formField('Depends on', qSel));
				dynamic.appendChild(el('div', { class: 'muted' }, ['Will show when the selected text question has any answer.']));
			}
		}

		rerenderEditor();
		return wrapper;
	}

	function optionsEditor(q, state) {
		const container = el('div');
		container.appendChild(sectionTitle('Options'));

		function persistSurvey() {
			if (!state.current.id) { state.current.id = generateId('survey'); }
			state.current.updatedAt = Date.now();
			saveSurvey(state.current);
		}

		function createOptionRow(opt) {
			const row = el('div', { class: 'option-item' }, [
				inputText(opt.label, v => { opt.label = v; persistSurvey(); }),
				button('Remove', 'ghost', () => {
					q.options = q.options.filter(o => o.id !== opt.id);
					persistSurvey();
					row.remove();
					toast('Option removed');
				})
			]);
			return row;
		}

		q.options.forEach(opt => {
			container.appendChild(createOptionRow(opt));
		});

		// Allow adding options for both Single (radio) and Multiple (checkbox)
		if (q.type === 'single' || q.type === 'multiple') {
			container.appendChild(button('Add option', 'ghost', () => {
				const newOpt = { id: generateId('opt'), label: `Option ${q.options.length + 1}` };
				q.options.push(newOpt);
				persistSurvey();
				container.insertBefore(createOptionRow(newOpt), container.lastChild);
				toast('Option added');
			}));
		}

		// Preview radios/checkboxes as they will appear
		const preview = el('div', { style: 'margin-top:8px;' }, [
			labelEl('Preview'),
			...q.options.map(opt => {
				const id = generateId('prev');
				return el('div', { class: 'option-item' }, [
					el('input', { type: q.type === 'multiple' ? 'checkbox' : 'radio', id, disabled: 'disabled', name: q.id }),
					el('label', { for: id }, [opt.label || ''])
				]);
			})
		]);
		container.appendChild(preview);
		return container;
	}

	function ratingEditor(q) {
		const container = el('div');
		container.appendChild(sectionTitle('Scale'));
		container.appendChild(el('div', { class: 'row' }, [
			el('div', { class: 'col' }, [labelEl('Max (3-10)'), inputText(String(q.scaleMax || 5), v => q.scaleMax = clampInt(parseInt(v, 10) || 5, 3, 10))])
		]));
		return container;
	}

	function clampInt(n, min, max) { return Math.max(min, Math.min(max, n)); }

	function renderTake(root, params) {
		const surveys = getAllSurveys();
		const survey = params.id ? getSurveyById(params.id) : null;
		if (!survey) {
		root.appendChild(panel('Choose a survey to take', [
			...surveys.map(s => el('div', { class: 'question' }, [
				el('div', { class: 'section-title' }, [s.title]),
				el('div', { style: 'color:#aab0c6;margin-bottom:8px;' }, [s.description || 'No description']),
				divRow([ button('Open', 'primary', () => navigate(`take?id=${s.id}`)) ])
			]))
		]));

		// Also show elections so users can vote
		const elections = getAllElections();
		root.appendChild(panel('Vote in an election', [
			...(elections.length ? elections.map(e => el('div', { class: 'question' }, [
				el('div', { class: 'section-title' }, [e.title || '(Untitled)']),
				el('div', { style: 'color:#aab0c6;margin-bottom:8px;' }, [e.description || 'No description']),
				divRow([ button('Open', 'primary', () => navigate(`vote?id=${e.id}`)) ])
			])) : [el('div', { class: 'emptystate' }, ['No elections available.'])])
		]));
			return;
		}

		const state = { answers: {} };
		const questionNodes = new Map();

		const panelNode = panel(survey.title, [
			el('div', { class: 'pill' }, [`Questions: ${survey.questions.length}`]),
			el('div', { style: 'margin:10px 0;color:#aab0c6;' }, [survey.description || '']),
			...survey.questions.map(q => renderQuestionForTake(q, state, questionNodes)),
			el('div', { class: 'footer-actions' }, [
				button('Submit responses', 'success', () => onSubmit())
			])
		]);
		root.appendChild(panelNode);

		applyVisibility();
		const appRoot = document.getElementById('app-root');
		appRoot && appRoot.addEventListener('visibilityUpdate', applyVisibility);

		function onSubmit() {
			// Ensure state reflects current DOM selections (safety for voice/edge cases)
			syncAnswersFromDom();
			// Require user login before allowing submit
			if (!isUserLoggedIn()) {
				const current = `user?mode=login&redirect=${encodeURIComponent(`results?id=${survey.id}`)}`;
				toast('Login required');
				navigate(`user?mode=login&redirect=${encodeURIComponent(`take?id=${survey.id}`)}`);
				return;
			}
			// validation
			for (const q of survey.questions) {
				if (!isQuestionVisible(q, state.answers)) continue;
				if (q.required) {
					const v = state.answers[q.id];
					if (v == null || (Array.isArray(v) && v.length === 0) || (typeof v === 'string' && !v.trim())) {
						toast('Please answer all required questions', { variant: 'error' });
						return;
					}
				}
			}
			const sess = getUserSession();
			saveResponse({ id: generateId('resp'), surveyId: survey.id, createdAt: Date.now(), answers: state.answers, userId: sess?.userId || null, username: sess?.username || 'anonymous' });
			toast('Thanks! Response recorded');
			navigate(`results?id=${survey.id}`);
		}

		function isQuestionVisible(question, answers) {
			const rule = question.visibility;
			if (!rule || rule.type === 'always') return true;
			if (rule.type === 'optionEquals') {
				const ans = answers[rule.questionId];
				if (Array.isArray(ans)) return ans.includes(rule.optionId);
				return ans === rule.optionId;
			}
			if (rule.type === 'textFilled') {
				const v = answers[rule.questionId];
				return typeof v === 'string' && v.trim().length > 0;
			}
			return true;
		}

		function syncAnswersFromDom() {
			for (const q of survey.questions) {
				if (q.type === 'single') {
					const sel = document.querySelector(`input[type="radio"][name="${CSS.escape(q.id)}"]:checked`);
					if (sel) { state.answers[q.id] = sel.value; }
				} else if (q.type === 'multiple') {
					const nodes = document.querySelectorAll(`input[type="checkbox"][data-qid="${CSS.escape(q.id)}"]:checked`);
					const values = Array.from(nodes).map(n => n.value);
					if (values.length) { state.answers[q.id] = values; }
				}
			}
		}

		function applyVisibility() {
			for (const q of survey.questions) {
				const node = questionNodes.get(q.id);
				if (!node) continue;
				node.style.display = isQuestionVisible(q, state.answers) ? '' : 'none';
			}
		}
	}

	function renderQuestionForTake(q, state, nodeMap) {
		const container = el('div', { class: 'question', 'data-qid': q.id }, [
			el('div', { class: 'section-title' }, [q.title || '(Untitled)']),
        q.required ? el('span', { class: 'pill' }, ['Required']) : null,
		]);
		nodeMap && nodeMap.set(q.id, container);
		if (q.type === 'single') {
        // TTS: read question and options
        container.appendChild(divRow([
            button('🔊 Read question', 'ghost', () => {
                const optionsText = (q.options||[]).map((o, i) => `Option ${i+1}: ${o.label||''}`).join('. ');
                speak(`${q.title || 'Question'}. ${optionsText}. Say option number to select.`);
            }),
            button('⏹ Stop', 'ghost', () => stopSpeaking())
        ]));
		// Voice select button for single choice (always visible; shows toast if unsupported)
		container.appendChild(divRow([
            button('🎙️ Speak option', 'ghost', async () => {
                if (!canUseSpeechRecognition()) { toast('Speech not supported in this browser'); return; }
                const idxs = await recognizeIndices(q.options.length, 'Say option number');
                if (!idxs.length) { toast('No matching option'); return; }
                const idx = idxs[0];
                const target = q.options[idx-1];
                if (!target) { toast('No matching option'); return; }
                state.answers[q.id] = target.id;
                setRadioCheckedByValue(q.id, target.id);
                const app = document.getElementById('app-root'); const evt = new Event('visibilityUpdate'); app && app.dispatchEvent(evt);
                toast(`Selected: Option ${idx}`);
            })
		]));
        q.options.forEach((opt, idx) => {
				const id = generateId('inp');
			container.appendChild(el('div', { class: 'option-item' }, [
				el('input', { type: 'radio', id, name: q.id, value: opt.id, 'data-qid': q.id, onchange: e => { state.answers[q.id] = opt.id; const app = document.getElementById('app-root'); /* visibility update */ const evt = new Event('visibilityUpdate'); app && app.dispatchEvent(evt); } }),
                el('label', { for: id }, [opt.label || `Option ${idx + 1}`])
				]));
			});
		} else if (q.type === 'multiple') {
        // TTS: read question and options
        container.appendChild(divRow([
            button('🔊 Read question', 'ghost', () => {
                const optionsText = (q.options||[]).map((o, i) => `Option ${i+1}: ${o.label||''}`).join('. ');
                speak(`${q.title || 'Question'}. ${optionsText}. You can say multiple numbers, like option one and three.`);
            }),
            button('⏹ Stop', 'ghost', () => stopSpeaking())
        ]));
		// Voice select button for multi select (always visible)
		container.appendChild(divRow([
            button('🎙️ Speak option(s)', 'ghost', async () => {
                if (!canUseSpeechRecognition()) { toast('Speech not supported in this browser'); return; }
                const idxs = await recognizeIndices(q.options.length, 'Say option number(s)');
                if (!idxs.length) { toast('No matching option'); return; }
                const ids = idxs.map(i => (q.options[i-1] && q.options[i-1].id) ? q.options[i-1].id : null).filter(Boolean);
                state.answers[q.id] = ids;
                setCheckboxesExclusive(ids, q.id);
                const app = document.getElementById('app-root'); const evt = new Event('visibilityUpdate'); app && app.dispatchEvent(evt);
                toast(`Selected: ${idxs.map(n=>`Option ${n}`).join(', ')}`);
            })
		]));
        q.options.forEach((opt, idx) => {
				const id = generateId('inp');
			container.appendChild(el('div', { class: 'option-item' }, [
				el('input', { type: 'checkbox', id, value: opt.id, 'data-qid': q.id, onchange: e => { 
					const cur = Array.isArray(state.answers[q.id]) ? state.answers[q.id] : [];
					if (e.target.checked) {
						state.answers[q.id] = Array.from(new Set(cur.concat(opt.id)));
					} else {
						state.answers[q.id] = cur.filter(x => x !== opt.id);
					}
					const app = document.getElementById('app-root'); const evt = new Event('visibilityUpdate'); app && app.dispatchEvent(evt);
				} }),
                el('label', { for: id }, [opt.label || `Option ${idx + 1}`])
				]));
			});
		function toggleMulti(qid, oid) { /* replaced by state-from-input handler */ }
		} else if (q.type === 'text') {
			// TTS: read question
			container.appendChild(divRow([
				button('🔊 Read question', 'ghost', () => {
					speak(`${q.title || 'Question'}. Please speak your answer.`);
				}),
				button('⏹ Stop', 'ghost', () => stopSpeaking())
			]));
			// Voice input button for text
			container.appendChild(divRow([
				button('🎙️ Speak answer', 'ghost', async () => {
					if (!canUseSpeechRecognition()) { toast('Speech not supported in this browser'); return; }
					toast('Please speak your answer');
					recognizeSpeechOnce(
						(transcript) => {
							toast(`Heard: ${transcript}`);
							const input = container.querySelector('input[type="text"]');
							if (input) {
								input.value = transcript;
								state.answers[q.id] = transcript;
								const app = document.getElementById('app-root'); const evt = new Event('visibilityUpdate'); app && app.dispatchEvent(evt);
								toast('Answer recorded');
							}
						},
						(error) => {
							toast('Speech recognition error: ' + error);
						}
					);
				})
			]));
			container.appendChild(inputText('', v => { state.answers[q.id] = v; const app = document.getElementById('app-root'); const evt = new Event('visibilityUpdate'); app && app.dispatchEvent(evt); }, { placeholder: 'Your answer' }));
		} else if (q.type === 'file') {
			const input = el('input', { type: 'file', accept: '*/*', onchange: e => onFile(e) });
			container.appendChild(input);
			function onFile(e) {
				const f = e.target.files && e.target.files[0];
				if (!f) return;
				const reader = new FileReader();
				reader.onload = () => { state.answers[q.id] = reader.result; const app = document.getElementById('app-root'); const evt = new Event('visibilityUpdate'); app && app.dispatchEvent(evt); toast('File attached'); };
				reader.readAsDataURL(f);
			}
		} else if (q.type === 'photo') {
			// Prefer live camera capture; fallback to file input
			const captureBtn = button('📸 Capture photo', 'success', async () => {
				try {
					if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { toast('Camera not available'); return; }
					const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
					const video = el('video', { autoplay: 'autoplay', playsinline: 'playsinline', style: 'display:none;' });
					video.srcObject = stream;
					container.appendChild(video);
					await new Promise(res => { video.onloadedmetadata = () => { try { video.play(); } catch{} res(); }; });
					const w = video.videoWidth || 640; const h = video.videoHeight || 480;
					const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
					const ctx = canvas.getContext('2d'); ctx.drawImage(video, 0, 0, w, h);
					const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
					// stop camera
					(stream.getTracks()||[]).forEach(t => t.stop());
					try { video.srcObject = null; video.remove(); } catch {}
					state.answers[q.id] = dataUrl;
					const app = document.getElementById('app-root'); const evt = new Event('visibilityUpdate'); app && app.dispatchEvent(evt);
					toast('Photo captured');
				} catch (err) {
					toast('Failed to capture photo');
				}
			});
			container.appendChild(captureBtn);
			// Fallback uploader
			const input = el('input', { type: 'file', accept: 'image/*', capture: 'environment', onchange: e => onPhoto(e) });
			container.appendChild(input);
			function onPhoto(e) {
				const f = e.target.files && e.target.files[0];
				if (!f) return;
				const reader = new FileReader();
				reader.onload = () => { state.answers[q.id] = reader.result; const app = document.getElementById('app-root'); const evt = new Event('visibilityUpdate'); app && app.dispatchEvent(evt); toast('Photo captured'); };
				reader.readAsDataURL(f);
			}
		} else if (q.type === 'rating') {
			const max = q.scaleMax || 5;
			// TTS: read question
			container.appendChild(divRow([
				button('🔊 Read question', 'ghost', () => {
					speak(`${q.title || 'Question'}. Please rate from 1 to ${max}.`);
				}),
				button('⏹ Stop', 'ghost', () => stopSpeaking())
			]));
			// Voice input button for rating
			container.appendChild(divRow([
				button('🎙️ Speak rating', 'ghost', async () => {
					if (!canUseSpeechRecognition()) { toast('Speech not supported in this browser'); return; }
					const idxs = await recognizeIndices(max, `Say one or more ratings from 1 to ${max}`);
					if (!idxs.length) { toast('No valid rating'); return; }
					const ratings = idxs; // idxs are already 1-based numbers
					state.answers[q.id] = ratings;
					// Set all selected ratings using checkbox function
					setCheckboxesExclusive(ratings.map(r => r.toString()), q.id);
					const app = document.getElementById('app-root'); const evt = new Event('visibilityUpdate'); app && app.dispatchEvent(evt);
					toast(`Selected ratings: ${ratings.join(', ')}`);
				})
			]));
			const row = el('div', { class: 'row' });
			for (let i = 1; i <= max; i++) {
				const id = generateId('star');
				row.appendChild(el('div', { class: 'option-item' }, [
					el('input', { type: 'checkbox', id, name: q.id, value: i, 'data-qid': q.id, onchange: e => { 
						const cur = Array.isArray(state.answers[q.id]) ? state.answers[q.id] : [];
						if (e.target.checked) {
							state.answers[q.id] = Array.from(new Set(cur.concat(i)));
						} else {
							state.answers[q.id] = cur.filter(x => x !== i);
						}
						const app = document.getElementById('app-root'); const evt = new Event('visibilityUpdate'); app && app.dispatchEvent(evt);
					} }),
					el('label', { for: id }, [String(i)])
				]));
			}
			container.appendChild(row);
		}
		return container;
	}

	function renderResults(root, params) {
		const surveyId = params.id;
		const surveys = getAllSurveys();
		if (!surveyId) {
			root.appendChild(panel('Select a survey to view results', [
				...surveys.map(s => el('div', { class: 'question' }, [
					el('div', { class: 'section-title' }, [s.title]),
					button('View results', 'primary', () => navigate(`results?id=${s.id}`))
				]))
			]));
			return;
		}
		const survey = getSurveyById(surveyId);
		if (!survey) { root.appendChild(el('div', { class: 'emptystate' }, ['Survey not found.'])); return; }
		const responses = getResponsesForSurvey(surveyId);

		root.appendChild(panel(`${survey.title} — Results`, [
			el('div', { class: 'pill' }, [`Responses: ${responses.length}`]),
			// Respondent details list
			el('div', { class: 'question' }, [
				el('div', { class: 'section-title' }, ['Respondents']),
				...(responses.length ? responses.map(r => el('div', { class: 'option-item' }, [
					el('div', { class: 'code' }, [r.username ? `${r.username}` : '(anonymous)']),
					el('div', { class: 'muted' }, [new Date(r.createdAt).toLocaleString()])
				])) : [el('div', { class: 'emptystate' }, ['No respondents yet.'])])
			]),
			...survey.questions.map(q => renderQuestionResults(q, responses))
		]));
	}

	function renderQuestionResults(q, responses) {
		const container = el('div', { class: 'question' });
		container.appendChild(el('div', { class: 'section-title' }, [q.title || '(Untitled)']));
		const canvasId = generateId('chart');

		if (q.type === 'single' || q.type === 'multiple') {
			const counts = new Map();
			q.options.forEach(o => counts.set(o.id, 0));
			responses.forEach(r => {
				const ans = r.answers[q.id];
				if (!ans) return;
				if (Array.isArray(ans)) ans.forEach(x => counts.set(x, (counts.get(x) || 0) + 1));
				else counts.set(ans, (counts.get(ans) || 0) + 1);
			});
			const labels = q.options.map(o => o.label);
			const data = q.options.map(o => counts.get(o.id) || 0);
			container.appendChild(el('canvas', { id: canvasId, width: 400, height: 240 }));
			queueMicrotask(() => new Chart(document.getElementById(canvasId), {
				type: 'bar',
				data: { labels, datasets: [{ label: 'Responses', data, backgroundColor: '#6ea8fe' }] },
				options: {
					scales: {
						y: {
							beginAtZero: true,
							ticks: {
								precision: 0,
								stepSize: 1,
								callback: (value) => Number.isInteger(value) ? value : ''
							}
						}
					},
					plugins: { legend: { display: false } }
				}
			}));
		} else if (q.type === 'text') {
			const answers = responses.map(r => r.answers[q.id]).filter(Boolean);
			if (!answers.length) { container.appendChild(el('div', { class: 'emptystate' }, ['No responses yet.'])); return container; }
			answers.forEach(a => container.appendChild(el('div', { class: 'code', style: 'margin:6px 0;' }, [String(a)])));
		} else if (q.type === 'file' || q.type === 'photo') {
			const files = responses.map(r => r.answers[q.id]).filter(Boolean);
			if (!files.length) { container.appendChild(el('div', { class: 'emptystate' }, ['No files yet.'])); return container; }
			files.forEach(dataUrl => {
				if (q.type === 'photo') {
					const img = el('img', { src: dataUrl, alt: 'photo', style: 'max-width:100%;border:1px solid #253055;border-radius:8px;margin:6px 0;' });
					container.appendChild(img);
				} else {
					const link = el('a', { href: dataUrl, download: 'file', class: 'btn ghost' }, ['Download file']);
					container.appendChild(link);
				}
			});
		} else if (q.type === 'rating') {
			// Handle both single values and arrays (for multiple rating selections)
			const allValues = [];
			responses.forEach(r => {
				const answer = r.answers[q.id];
				if (Array.isArray(answer)) {
					// Multiple ratings selected
					allValues.push(...answer.filter(v => typeof v === 'number'));
				} else if (typeof answer === 'number') {
					// Single rating selected
					allValues.push(answer);
				}
			});
			
			const avg = allValues.length ? (allValues.reduce((a,b)=>a+b,0)/allValues.length).toFixed(2) : '—';
			container.appendChild(el('div', { class: 'pill' }, [`Average: ${avg}`]));
			container.appendChild(el('div', { class: 'pill' }, [`Total ratings: ${allValues.length}`]));
			
			const buckets = Array.from({ length: q.scaleMax || 5 }, () => 0);
			allValues.forEach(v => { if (v>=1 && v<=buckets.length) buckets[v-1]++; });
			const labels = buckets.map((_, i) => String(i+1));
			const canvas = el('canvas', { id: canvasId, width: 400, height: 240 });
			container.appendChild(canvas);
			queueMicrotask(() => new Chart(canvas, {
				type: 'bar',
				data: { labels, datasets: [{ label: 'Count', data: buckets, backgroundColor: '#34d399' }] },
				options: {
					scales: {
						y: {
							beginAtZero: true,
							ticks: {
								precision: 0,
								stepSize: 1,
								callback: (value) => Number.isInteger(value) ? value : ''
							}
						}
					},
					plugins: { legend: { display: false } }
				}
			}));
		}
		return container;
	}

	// --- UI helpers
	function panel(title, children) {
		return el('div', { class: 'panel' }, [
			el('div', { class: 'section-title' }, [title]),
			...children.filter(Boolean)
		]);
	}

	function sectionTitle(text) { return el('div', { class: 'section-title' }, [text]); }
	function labelEl(text) { return el('label', {}, [text]); }

	function formField(labelText, control) {
		const wrapper = el('div', {}, [
			labelEl(labelText),
			control
		]);
		return wrapper;
	}

	function inputText(value, oninput, attrs = {}) {
		const input = el('input', { type: attrs.type || 'text', value: value || '', placeholder: attrs.placeholder || '', autocomplete: attrs.autocomplete, oninput: e => oninput(e.target.value) });
		return input;
	}

	function textarea(value, oninput) {
		return el('textarea', { oninput: e => oninput(e.target.value) }, [value || '']);
	}

	function select(value, onchange, options) {
		const sel = el('select', { class: 'question-type', onchange: e => onchange(e.target.value) }, options.map(o => el('option', { value: o.value, selected: String(value) === String(o.value) ? 'selected' : undefined }, [o.label])));
		return sel;
	}

	function checkbox(checked, onchange) {
		return el('input', { type: 'checkbox', checked: checked ? 'checked' : undefined, onchange: e => onchange(e.target.checked) });
	}

	function button(text, variant, onclick) {
		return el('button', { class: `btn ${variant||''}`.trim(), onclick }, [text]);
	}

	function divRow(children) { return el('div', { class: 'row' }, children); }

	function surveyHistoryCard(s, onOpen, onDuplicate, onDelete) {
		const shareUrl = `${location.origin}${location.pathname}#/take?id=${s.id}`;
		const responses = getResponsesForSurvey(s.id);
		return el('div', { class: 'question' }, [
			el('div', { class: 'section-title' }, [s.title || '(Untitled)']),
			el('div', { style: 'color:#aab0c6;margin-bottom:8px;' }, [s.description || 'No description']),
		el('div', { class: 'pill' }, [`Created: ${new Date(s.createdAt).toLocaleString()} · Updated: ${new Date(s.updatedAt||s.createdAt).toLocaleString()} · Responses: ${responses.length}`]),
			divRow([
				button('Edit', 'ghost', onOpen),
				button('Duplicate', 'ghost', onDuplicate),
				button('Delete', 'danger', onDelete),
				button('Take', 'primary', () => navigate(`take?id=${s.id}`)),
			button('Results', 'ghost', () => navigate(`results?id=${s.id}`))
			]),
			el('div', { class: 'inline-actions', style: 'margin-top:8px;' }, [
				el('div', { class: 'code', style: 'user-select: all; flex:1;' }, [shareUrl]),
			button('Copy link', 'ghost', () => copyToClipboard(shareUrl)),
			button('Share', 'ghost', () => { if (!shareNative({ title: 'Survey link', text: s.title || 'Survey', url: shareUrl })) copyToClipboard(shareUrl); }),
			button('WhatsApp', 'ghost', () => shareViaWhatsApp(shareUrl, s.title || 'Survey link')),
			button('Email', 'ghost', () => shareViaEmail(shareUrl, 'Survey link', s.title || 'Please open this link:'))
			])
		]);
	}

	// Minimal element helper
	function el(tag, attrs = {}, children = []) {
		const node = document.createElement(tag);
		for (const [k, v] of Object.entries(attrs)) {
			if (v == null) continue;
			if (k === 'class') node.className = v;
			else if (k === 'style') node.setAttribute('style', v);
			else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
			else if (v === 'checked' || v === 'selected' || v === 'disabled') node.setAttribute(k, v);
			else if (k in node) try { node[k] = v; } catch { node.setAttribute(k, v); }
			else node.setAttribute(k, v);
		}
		(constArray(children)).forEach(child => {
			if (child == null) return;
			if (typeof child === 'string') node.appendChild(document.createTextNode(child));
			else node.appendChild(child);
		});
		return node;
	}

	function constArray(x) { return Array.isArray(x) ? x : [x]; }

	function copyToClipboard(text) {
		if (navigator.clipboard && navigator.clipboard.writeText) {
			navigator.clipboard.writeText(text).then(() => toast('Link copied'));
			return;
		}
		const ta = document.createElement('textarea');
		ta.value = text; document.body.appendChild(ta); ta.select();
		try { document.execCommand('copy'); toast('Link copied'); } finally { document.body.removeChild(ta); }
	}

	function toast(message, opts = {}) {
		const container = document.getElementById('toast-container');
		if (!container) return;
		const t = document.createElement('div');
		t.className = 'toast';
		t.textContent = message;
		container.appendChild(t);
		setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity 200ms ease'; }, 1800);
		setTimeout(() => { t.remove(); }, 2100);
	}

// --- Voice (Web Speech API)
function canUseSpeechRecognition() {
	return typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
}

function shareNative({ title, text, url }) {
	try {
		if (navigator.share) { navigator.share({ title, text, url }); return true; }
		return false;
	} catch { return false; }
}

function shareViaWhatsApp(url, text = '') {
	const msg = encodeURIComponent(text ? `${text} ${url}` : url);
	const wa = `https://wa.me/?text=${msg}`;
	window.open(wa, '_blank');
}

function shareViaEmail(url, subject = 'Survey link', bodyText = 'Please open this link:') {
	const mail = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(bodyText + '\n' + url)}`;
	window.location.href = mail;
}

function recognizeSpeechOnce(onText, onError) {
	try {
		const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
		if (!SR) { onError && onError(new Error('Speech recognition not supported')); toast('Speech not supported'); return; }
		const rec = new SR();
		rec.lang = (navigator && navigator.language) ? navigator.language : 'en-US';
		rec.interimResults = false;
		rec.maxAlternatives = 3;
    rec.onresult = (e) => {
        const res = e.results && e.results[0];
        const alts = [];
        if (res) {
            for (let i = 0; i < res.length; i++) {
                const t = res[i] && res[i].transcript ? String(res[i].transcript) : '';
                if (t) alts.push(t);
            }
        }
        const primary = alts[0] || '';
        const combined = alts.join(' ');
        if (primary) { try { toast(`Heard: ${primary}`); } catch {} }
        onText && onText(combined || primary);
        rec.stop();
    };
		rec.onerror = (e) => { onError && onError(e.error || e); toast('Speech error'); };
		rec.onnomatch = () => { onError && onError(new Error('No match')); toast('Did not catch that'); };
		rec.start();
		toast('Listening...');
	} catch (err) {
		onError && onError(err);
		toast('Speech error');
	}
}

// Prompt for just a number/ordinal and return extracted indices (1-based)
function recognizeIndices(max, promptText) {
    return new Promise((resolve) => {
        try { if (promptText) toast(promptText); else toast('Say the number'); } catch {}
        recognizeSpeechOnce((text) => {
            const idxs = extractSpokenIndices(text, max);
            resolve(idxs);
        }, () => resolve([]));
    });
}

// --- Text-to-Speech (TTS)
function canUseSpeechSynthesis() {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

function speak(text, opts = {}) {
    try {
        if (!canUseSpeechSynthesis()) { toast('Speech output not supported'); return; }
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = (navigator && navigator.language) ? navigator.language : 'en-US';
        utter.rate = opts.rate || 1.0;
        utter.pitch = opts.pitch || 1.0;
        utter.volume = opts.volume || 1.0;
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(utter);
    } catch {}
}

function stopSpeaking() {
    try { if (canUseSpeechSynthesis()) window.speechSynthesis.cancel(); } catch {}
}

function normalizeString(str) {
	return String(str || '')
		.toLowerCase()
		.normalize('NFD')
		.replace(/[^a-z0-9\s]/g, '')
		.replace(/\s+/g, ' ')
		.trim();
}

function findBestLabelMatch(transcript, labels) {
	const t = normalizeString(transcript);
	if (!t) return null;
	const candidates = labels.map(l => ({ raw: l, clean: normalizeString(l) }));
	// exact include
	let hit = candidates.find(c => t.includes(c.clean) || c.clean.includes(t));
	if (hit) return hit.raw;
	// word overlap
	const tWords = new Set(t.split(' '));
	let best = null; let bestScore = 0;
	for (const c of candidates) {
		const w = c.clean.split(' ');
		const score = w.reduce((acc, x) => acc + (tWords.has(x) ? 1 : 0), 0);
		if (score > bestScore) { bestScore = score; best = c; }
	}
	return bestScore > 0 ? (best && best.raw) : null;
}

// Extract a single rating number for rating questions (ignores multiple numbers)
function extractSingleRating(transcript, max) {
	const t = normalizeString(transcript);
	if (!t) return 0;
	
	const map = {
		'zero': 0, 'one': 1, 'two': 2, 'three': 3, 'four': 4, 'five': 5,
		'six': 6, 'seven': 7, 'eight': 8, 'nine': 9, 'ten': 10,
		'first': 1, 'second': 2, 'third': 3, 'fourth': 4, 'fifth': 5,
		'sixth': 6, 'seventh': 7, 'eighth': 8, 'ninth': 9, 'tenth': 10
	};
	
	// Look for the first valid number only
	const words = t.split(' ');
	for (const word of words) {
		// Check direct digits
		if (/^\d+$/.test(word)) {
			const num = parseInt(word);
			if (num >= 1 && num <= max) return num;
		}
		// Check word numbers
		if (map[word] !== undefined && map[word] >= 1 && map[word] <= max) {
			return map[word];
		}
	}
	
	// Check for ordinal numbers like "1st", "2nd", etc.
	const ordinalMatch = t.match(/\b(\d{1,2})(st|nd|rd|th)\b/);
	if (ordinalMatch) {
		const num = parseInt(ordinalMatch[1]);
		if (num >= 1 && num <= max) return num;
	}
	
	return 0; // No valid single rating found
}

// Map spoken numbers/ordinals to 1-based indices and return matches within range
function extractSpokenIndices(transcript, max) {
	const t = normalizeString(transcript);
	if (!t) return [];
    // normalize connectors to spaces and remove filler words
    const cleaned = t
        .replace(/\b(option|options|select|choose|pick)\b/g, ' ')
        .replace(/\sand\s|\,|\-/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const words = cleaned.split(' ');
	const map = {
		'zero': 0, 'one': 1, 'two': 2, 'three': 3, 'four': 4, 'five': 5,
		'six': 6, 'seven': 7, 'eight': 8, 'nine': 9, 'ten': 10,
		'first': 1, 'second': 2, 'third': 3, 'fourth': 4, 'fifth': 5,
		'sixth': 6, 'seventh': 7, 'eighth': 8, 'ninth': 9, 'tenth': 10
	};
	const found = new Set();
	// digits in string (support separators like '1, 3')
    const digitMatches = cleaned.match(/\b(\d{1,2})\b/g) || [];
	digitMatches.forEach(d => { const n = parseInt(d, 10); if (n>=1 && n<=max) found.add(n); });
	// ordinal numerals like 1st, 2nd, 3rd, 4th
    const ordinalNumMatches = cleaned.match(/\b(\d{1,2})(st|nd|rd|th)\b/g) || [];
	ordinalNumMatches.forEach(token => {
		const m = token.match(/(\d{1,2})/);
		if (m) { const n = parseInt(m[1], 10); if (n>=1 && n<=max) found.add(n); }
	});
	// word/ordinal matches
	words.forEach(w => { const n = map[w]; if (typeof n === 'number' && n>=1 && n<=max) found.add(n); });
	// contextual "option <token>" matches (e.g., option three, options 3 and 4)
    const optionCtx = t.match(/option[s]?\s+(\d{1,2}|\d{1,2}(?:st|nd|rd|th)|one|two|three|four|five|six|seven|eight|nine|ten|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)/g) || [];
	optionCtx.forEach(seg => {
		const token = seg.replace(/option[s]?\s+/, '');
		let n = null;
		if (/^\d{1,2}(st|nd|rd|th)$/.test(token)) { n = parseInt(token, 10); }
		else if (/^\d{1,2}$/.test(token)) { n = parseInt(token, 10); }
		else if (map[token] != null) { n = map[token]; }
		if (typeof n === 'number' && n>=1 && n<=max) found.add(n);
	});

	// contextual "candidate <token>" matches (e.g., candidate 4, candidate four)
	const candCtx = t.match(/candidate[s]?\s+(\d{1,2}|\d{1,2}(?:st|nd|rd|th)|one|two|three|four|five|six|seven|eight|nine|ten|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)/g) || [];
	candCtx.forEach(seg => {
		const token = seg.replace(/candidate[s]?\s+/, '');
		let n = null;
		if (/^\d{1,2}(st|nd|rd|th)$/.test(token)) { n = parseInt(token, 10); }
		else if (/^\d{1,2}$/.test(token)) { n = parseInt(token, 10); }
		else if (map[token] != null) { n = map[token]; }
		if (typeof n === 'number' && n>=1 && n<=max) found.add(n);
	});
	return Array.from(found).sort((a,b)=>a-b);
}

// Programmatically check inputs so the UI reflects voice selections
function cssSelEscape(value) {
	try { return (window.CSS && CSS.escape) ? CSS.escape(String(value)) : String(value).replace(/([ #;?%&,.+*~\\:'"^$\[\]()=>|\/@])/g, '\\$1'); }
	catch { return String(value); }
}

function setRadioCheckedByValue(groupName, value) {
	const input = document.querySelector(`input[type="radio"][name="${cssSelEscape(groupName)}"][value="${cssSelEscape(String(value))}"]`);
	if (input) {
		input.checked = true;
		input.dispatchEvent(new Event('change', { bubbles: true }));
	}
}

function setCheckboxesCheckedByValues(values, qid) {
    (values||[]).forEach(v => {
        const input = document.querySelector(`input[type="checkbox"][data-qid="${cssSelEscape(String(qid))}"][value="${cssSelEscape(String(v))}"]`);
        if (input && !input.checked) {
            input.checked = true;
            input.dispatchEvent(new Event('change', { bubbles: true }));
        }
    });
}

function setCheckboxesExclusive(values, qid) {
    const set = new Set((values||[]).map(v => String(v)));
    const nodes = document.querySelectorAll(`input[type="checkbox"][data-qid="${cssSelEscape(String(qid))}"]`);
    nodes.forEach(input => {
        const shouldCheck = set.has(String(input.value));
        if (input.checked !== shouldCheck) {
            input.checked = shouldCheck;
            input.dispatchEvent(new Event('change', { bubbles: true }));
        }
    });
}
})();


