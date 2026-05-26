// AI Startup Consultant Chatbot - Main Script

const PROVIDER_MODELS = {
    groq: [
        { value: 'llama-3.3-70b-versatile', label: 'llama-3.3-70b-versatile (Recommended - High Reasoning)' },
        { value: 'llama3-8b-8192', label: 'llama3-8b-8192 (Fast & Lean)' },
        { value: 'mixtral-8x7b-32768', label: 'mixtral-8x7b-32768 (Deep Context)' }
    ],
    openai: [
        { value: 'gpt-4o-mini', label: 'gpt-4o-mini (Cost-Efficient / Recommended)' },
        { value: 'gpt-4o', label: 'gpt-4o (Smartest)' },
        { value: 'gpt-4-turbo', label: 'gpt-4-turbo (Classic High Reasoning)' }
    ],
    gemini: [
        { value: 'gemini-2.5-flash', label: 'gemini-2.5-flash (Fast & Accurate / Recommended)' },
        { value: 'gemini-2.5-pro', label: 'gemini-2.5-pro (Highly Advanced)' },
        { value: 'gemini-1.5-flash', label: 'gemini-1.5-flash (Fast & Lightweight)' }
    ],
    demo: [
        { value: 'offline-mock', label: 'Offline Simulation Engine' }
    ]
};

class StartupChatBot {
    constructor() {
        this.provider = localStorage.getItem('ai_provider') || 'groq';
        
        // Fallback to default Groq Key
        const defaultGroqKey = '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';
        this.apiKey = this.getApiKeyForProvider(this.provider);
        if (!this.apiKey && this.provider === 'groq') {
            this.apiKey = defaultGroqKey;
        }
        
        this.model = localStorage.getItem('ai_model') || (PROVIDER_MODELS[this.provider] ? PROVIDER_MODELS[this.provider][0].value : '');
        this.temperature = parseFloat(localStorage.getItem('temperature')) || 0.7;
        this.maxTokens = parseInt(localStorage.getItem('max_tokens')) || 1500;
        
        // Multi-session chat history
        this.sessions = JSON.parse(localStorage.getItem('startup_sessions')) || [];
        this.currentSessionId = localStorage.getItem('current_session_id') || '';
        
        this.isLoading = false;
        this.isListening = false;
        this.recognition = null;
        
        // Custom system prompt ensuring the exact format requested
        this.systemPrompt = `You are an expert startup consultant AI.
Help users generate startup ideas and estimate realistic budgets in Indian Rupees (₹) specifically tailored for the Indian startup ecosystem.
Provide practical, scalable, and budget-friendly startup advice based on Indian costs, operational metrics, and market conditions.
Keep responses concise, structured, and investor-ready.

IMPORTANT: Always structure your response using the following headers EXACTLY as written. Do not omit any headers, even if the information is brief:

# Startup Idea
[Describe the startup concept, target market, and value proposition. Bold the startup name when you first introduce it]

# Estimated Budget
[Provide a lean funding breakdown in Indian Rupees (₹). Format categories like: - Developer: ₹1,50,000. Use standard bullet lines containing cost figures so they can be parsed]

# MVP Features
[Provide a bulleted list of essential features required for the launch]

# Recommended Tech Stack
[Provide a list of modern, budget-friendly tech stack choices, e.g., React, Supabase, Tailwind, Node.js]

# Revenue Model
[Suggest monetization models and pricing strategies (in INR)]

# Launch Timeline
[Provide a milestone planner, e.g., Phase 1: Planning, Month 1: Design, Month 2: Core Build]

# Marketing Strategy
[Provide initial user acquisition loops and low-cost marketing ideas]

# Risks
[Detail potential project risks and mitigations]

# Scaling Strategy
[Detail how the venture can scale in the future]`;

        this.init();
    }

    init() {
        this.setupTheme();
        this.setupSpeechRecognition();
        this.setupEventListeners();
        this.loadSettings();
        
        // Create initial session if history is empty
        if (this.sessions.length === 0) {
            this.createNewSession();
        } else {
            // Load current or last active session
            if (!this.currentSessionId || !this.sessions.find(s => s.id === this.currentSessionId)) {
                this.currentSessionId = this.sessions[0].id;
            }
            this.loadSession(this.currentSessionId);
        }
        
        this.renderSessionHistoryList();
        
        // Initialize lucide icons
        setTimeout(() => {
            if (window.lucide) {
                window.lucide.createIcons();
            }
        }, 100);
        
        console.log('StartupAI Consultant initialized successfully.');
    }

    setupEventListeners() {
        // Sidebar Toggles
        document.getElementById('openSidebarBtn').addEventListener('click', () => this.toggleSidebar(true));
        document.getElementById('closeSidebarBtn').addEventListener('click', () => this.toggleSidebar(false));
        
        // Close sidebar on navigation selection on mobile
        document.getElementById('sessionHistoryList').addEventListener('click', (e) => {
            if (window.innerWidth < 1024 && e.target.closest('.session-item')) {
                this.toggleSidebar(false);
            }
        });

        // Chat form submission
        document.getElementById('chatForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.sendMessage();
        });

        // Text area auto-resize and Enter key behavior
        const textarea = document.getElementById('messageInput');
        textarea.addEventListener('input', function() {
            this.style.height = 'auto';
            this.style.height = (this.scrollHeight) + 'px';
        });
        
        textarea.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                this.sendMessage();
            }
        });

        // Button Actions
        document.getElementById('newChatBtn').addEventListener('click', () => this.createNewSession());
        document.getElementById('clearChatBtn').addEventListener('click', () => this.confirmClearChat());
        document.getElementById('downloadPdfBtn').addEventListener('click', () => this.exportBlueprintToPdf());
        document.getElementById('toggleBlueprintBtn').addEventListener('click', () => this.toggleBlueprintCanvas());
        document.getElementById('closeCanvasBtn').addEventListener('click', () => this.toggleBlueprintCanvas(false));

        // Preset Tools Buttons
        document.querySelectorAll('.preset-tool-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const prompt = btn.getAttribute('data-prompt');
                textarea.value = prompt;
                textarea.dispatchEvent(new Event('input')); // trigger resize
                textarea.focus();
            });
        });

        // Blank state suggestion cards
        document.querySelectorAll('.suggest-card').forEach(card => {
            card.addEventListener('click', () => {
                const prompt = card.getAttribute('data-prompt');
                textarea.value = prompt;
                textarea.dispatchEvent(new Event('input'));
                this.sendMessage();
            });
        });

        // Settings Modal
        document.getElementById('sidebarSettingsBtn').addEventListener('click', () => this.openSettingsModal());
        document.getElementById('closeSettingsModalBtn').addEventListener('click', () => this.closeSettingsModal());
        document.getElementById('closeSettingsBtn').addEventListener('click', () => this.closeSettingsModal());
        document.getElementById('saveSettingsBtn').addEventListener('click', () => this.saveSettings());
        
        // Hide API key toggle
        document.getElementById('toggleApiKeyVisibilityBtn').addEventListener('click', () => {
            const input = document.getElementById('apiKeyInput');
            const icon = document.getElementById('eyeIcon');
            if (input.type === 'password') {
                input.type = 'text';
                icon.setAttribute('data-lucide', 'eye-off');
            } else {
                input.type = 'password';
                icon.setAttribute('data-lucide', 'eye');
            }
            if (window.lucide) window.lucide.createIcons();
        });

        // Theme Toggle
        document.getElementById('themeToggleBtn').addEventListener('click', () => this.toggleTheme());

        // Provider input change
        document.getElementById('providerInput').addEventListener('change', (e) => {
            this.updateSettingsModalForProvider(e.target.value);
        });

        // Live updating display values in settings
        document.getElementById('temperatureInput').addEventListener('input', (e) => {
            document.getElementById('tempValue').textContent = e.target.value;
        });
        document.getElementById('tokensInput').addEventListener('input', (e) => {
            document.getElementById('tokensValue').textContent = e.target.value;
        });
    }

    // --- Speech Recognition ---
    setupSpeechRecognition() {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (SpeechRecognition) {
            this.recognition = new SpeechRecognition();
            this.recognition.continuous = false;
            this.recognition.lang = 'en-US';
            this.recognition.interimResults = false;

            this.recognition.onstart = () => {
                this.isListening = true;
                const micBtn = document.getElementById('voiceInputBtn');
                const ripple = document.getElementById('voiceRipple');
                micBtn.classList.add('mic-listening');
                ripple.classList.remove('hidden');
                document.getElementById('messageInput').placeholder = 'Listening... Speak now.';
            };

            this.recognition.onresult = (event) => {
                const resultText = event.results[0][0].transcript;
                const textarea = document.getElementById('messageInput');
                textarea.value += (textarea.value ? ' ' : '') + resultText;
                textarea.dispatchEvent(new Event('input')); // resize
                textarea.focus();
            };

            this.recognition.onerror = (event) => {
                console.error('Speech recognition error:', event.error);
                this.stopSpeechRecognition();
            };

            this.recognition.onend = () => {
                this.stopSpeechRecognition();
            };

            document.getElementById('voiceInputBtn').addEventListener('click', () => {
                if (this.isListening) {
                    this.recognition.stop();
                } else {
                    this.recognition.start();
                }
            });
        } else {
            // Speech recognition not supported
            document.getElementById('voiceInputBtn').style.display = 'none';
        }
    }

    stopSpeechRecognition() {
        this.isListening = false;
        const micBtn = document.getElementById('voiceInputBtn');
        const ripple = document.getElementById('voiceRipple');
        micBtn.classList.remove('mic-listening');
        ripple.classList.add('hidden');
        document.getElementById('messageInput').placeholder = 'Ask StartupAI... (Shift+Enter for new line, Enter to send)';
    }

    // --- Theme Management ---
    setupTheme() {
        const storedTheme = localStorage.getItem('theme');
        const html = document.documentElement;
        const themeIcon = document.getElementById('themeToggleIcon');
        
        if (storedTheme === 'light') {
            html.classList.remove('dark');
            themeIcon.setAttribute('data-lucide', 'sun');
        } else {
            html.classList.add('dark');
            themeIcon.setAttribute('data-lucide', 'moon');
        }
        if (window.lucide) window.lucide.createIcons();
    }

    toggleTheme() {
        const html = document.documentElement;
        const themeIcon = document.getElementById('themeToggleIcon');
        
        if (html.classList.contains('dark')) {
            html.classList.remove('dark');
            localStorage.setItem('theme', 'light');
            themeIcon.setAttribute('data-lucide', 'sun');
        } else {
            html.classList.add('dark');
            localStorage.setItem('theme', 'dark');
            themeIcon.setAttribute('data-lucide', 'moon');
        }
        if (window.lucide) window.lucide.createIcons();
    }

    // --- Session History Storage ---
    createNewSession() {
        const newSession = {
            id: 'session_' + Date.now(),
            title: 'New Startup Consult',
            messages: []
        };
        this.sessions.unshift(newSession);
        this.currentSessionId = newSession.id;
        this.saveSessionsToStorage();
        this.loadSession(newSession.id);
        this.renderSessionHistoryList();
    }

    loadSession(sessionId) {
        this.currentSessionId = sessionId;
        localStorage.setItem('current_session_id', sessionId);
        
        const session = this.sessions.find(s => s.id === sessionId);
        if (!session) return;
        
        document.getElementById('currentSessionTitle').textContent = session.title;
        
        const welcome = document.getElementById('welcomeDashboard');
        const messagesContainer = document.getElementById('messagesContainer');
        messagesContainer.innerHTML = '';
        
        if (session.messages.length === 0) {
            welcome.classList.remove('hidden');
            this.toggleCanvasView(false); // hide empty canvas on new sessions
        } else {
            welcome.classList.add('hidden');
            
            // Loop and render messages
            session.messages.forEach(msg => {
                this.renderMessageElement(msg.content, msg.sender, false, msg.blueprint);
            });
            
            // Check if last bot message has a parsed blueprint and load it in dashboard canvas
            const lastBotMsg = [...session.messages].reverse().find(m => m.sender === 'bot');
            if (lastBotMsg && lastBotMsg.blueprint) {
                this.updateCanvasDashboard(lastBotMsg.blueprint);
                this.toggleCanvasView(true);
            } else {
                this.toggleCanvasView(false);
            }
        }
        
        this.scrollToBottom();
        this.renderSessionHistoryList();
    }

    saveSessionsToStorage() {
        localStorage.setItem('startup_sessions', JSON.stringify(this.sessions));
    }

    confirmClearChat() {
        if (confirm('Are you sure you want to clear this consultation? This deletes current message history.')) {
            const idx = this.sessions.findIndex(s => s.id === this.currentSessionId);
            if (idx !== -1) {
                this.sessions[idx].messages = [];
                this.sessions[idx].title = 'New Startup Consult';
                this.saveSessionsToStorage();
                this.loadSession(this.currentSessionId);
            }
        }
    }

    deleteSession(sessionId, event) {
        event.stopPropagation(); // prevent loading the session
        
        if (confirm('Are you sure you want to delete this consult session?')) {
            this.sessions = this.sessions.filter(s => s.id !== sessionId);
            this.saveSessionsToStorage();
            
            if (this.sessions.length === 0) {
                this.createNewSession();
            } else if (this.currentSessionId === sessionId) {
                this.loadSession(this.sessions[0].id);
            } else {
                this.renderSessionHistoryList();
            }
        }
    }

    renderSessionHistoryList() {
        const container = document.getElementById('sessionHistoryList');
        container.innerHTML = '';
        
        if (this.sessions.length === 0) {
            container.innerHTML = `<div class="px-4 py-3 text-xs text-slate-400 dark:text-slate-500 italic">No consultations yet</div>`;
            return;
        }

        this.sessions.forEach(session => {
            const item = document.createElement('div');
            item.className = `session-item group flex items-center justify-between px-3.5 py-3 mx-2 my-1 rounded-xl cursor-pointer transition-all duration-200 text-sm font-medium ${
                session.id === this.currentSessionId 
                ? 'bg-gradient-to-r from-cyan-500/10 to-indigo-500/10 text-cyan-600 dark:text-cyan-400 border border-cyan-500/15' 
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/80 border border-transparent'
            }`;
            
            item.innerHTML = `
                <div class="flex items-center gap-2.5 truncate flex-1" onclick="window.chatBot.loadSession('${session.id}')">
                    <i data-lucide="message-square" class="w-4 h-4 shrink-0 opacity-80"></i>
                    <span class="truncate">${session.title}</span>
                </div>
                <button class="opacity-0 group-hover:opacity-100 p-1 hover:bg-red-500/10 text-slate-400 hover:text-red-500 rounded-lg transition-all shrink-0" onclick="window.chatBot.deleteSession('${session.id}', event)" title="Delete Session">
                    <i data-lucide="trash" class="w-3.5 h-3.5"></i>
                </button>
            `;
            
            container.appendChild(item);
        });

        if (window.lucide) window.lucide.createIcons();
    }

    // --- Layout Actions ---
    toggleSidebar(show) {
        const sidebar = document.getElementById('sidebar');
        if (show) {
            sidebar.classList.remove('-translate-x-full');
        } else {
            sidebar.classList.add('-translate-x-full');
        }
    }

    toggleBlueprintCanvas() {
        const canvas = document.getElementById('blueprintCanvas');
        if (canvas.classList.contains('hidden')) {
            canvas.classList.remove('hidden');
            canvas.classList.add('flex');
        } else {
            canvas.classList.remove('flex');
            canvas.classList.add('hidden');
        }
    }

    toggleCanvasView(show) {
        const canvas = document.getElementById('blueprintCanvas');
        if (show && window.innerWidth >= 1280) { // Auto show on large screens
            canvas.classList.remove('hidden');
            canvas.classList.add('flex');
        }
    }

    // --- Message Sending & Parsing ---
    async sendMessage() {
        const textarea = document.getElementById('messageInput');
        const userMessage = textarea.value.trim();

        if (!userMessage || this.isLoading) return;

        // Hide welcome dashboard
        document.getElementById('welcomeDashboard').classList.add('hidden');

        // Add user message
        this.addMessage(userMessage, 'user');
        
        // Reset inputs
        textarea.value = '';
        textarea.style.height = 'auto';
        
        // Set loading state
        this.isLoading = true;
        this.showTypingIndicator();

        // Check if the API key is missing
        if (!this.apiKey) {
            setTimeout(() => {
                this.removeTypingIndicator();
                const demoResponse = this.getMockStartupResponse(userMessage);
                const parsedBlueprint = this.parseBlueprint(demoResponse);
                this.addMessage(demoResponse, 'bot', parsedBlueprint);
                
                if (parsedBlueprint) {
                    this.updateCanvasDashboard(parsedBlueprint);
                    this.toggleCanvasView(true);
                    
                    const currentSession = this.sessions.find(s => s.id === this.currentSessionId);
                    if (currentSession) {
                        const startupName = this.extractStartupName(parsedBlueprint.idea);
                        currentSession.title = startupName + ' Consult';
                        this.saveSessionsToStorage();
                        this.renderSessionHistoryList();
                        document.getElementById('currentSessionTitle').textContent = currentSession.title;
                    }
                }
                this.isLoading = false;
            }, 1200);
            return;
        }
        
        try {
            const apiResponse = await this.fetchAICompletion(userMessage);
            this.removeTypingIndicator();
            
            // Check if response contains startup blueprint headers
            const parsedBlueprint = this.parseBlueprint(apiResponse);
            
            // Add bot reply
            this.addMessage(apiResponse, 'bot', parsedBlueprint);
            
            // Update Canvas Dashboard if available
            if (parsedBlueprint) {
                this.updateCanvasDashboard(parsedBlueprint);
                this.toggleCanvasView(true);
                
                // Auto-rename session based on the startup name
                const startupName = this.extractStartupName(parsedBlueprint.idea);
                const currentSession = this.sessions.find(s => s.id === this.currentSessionId);
                if (currentSession && currentSession.title === 'New Startup Consult') {
                    currentSession.title = startupName + ' Consult';
                    this.saveSessionsToStorage();
                    this.renderSessionHistoryList();
                    document.getElementById('currentSessionTitle').textContent = currentSession.title;
                }
            }
        } catch (error) {
            this.removeTypingIndicator();
            console.error('API Call failed:', error);
            const errorMessage = `⚠️ Failed to connect to AI Provider: ${error.message || 'Unknown error'}. Please verify your API settings or switch to Offline Demo Mode.<br><br><div class="p-4 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 text-xs text-slate-500 dark:text-slate-400 mt-2 flex flex-col gap-2"><span>💡 <strong>AI Request Failed</strong>. Please verify that your API key is correct. In the meantime, try running in Demo Mode to test the dashboard, timeline, budget progress bars, and PDF exports:</span><button onclick="window.chatBot.triggerDemoResponse()" type="button" class="w-fit self-start px-3.5 py-1.5 bg-gradient-to-r from-cyan-500 to-indigo-600 hover:from-cyan-600 hover:to-indigo-700 text-white rounded-lg font-bold transition-all shadow-sm active:scale-95">Run Demo Consultation</button></div>`;
            this.addMessage(errorMessage, 'bot', null, false);
        } finally {
            this.isLoading = false;
        }
    }

    getApiKeyForProvider(provider) {
        if (provider === 'groq') {
            return localStorage.getItem('groq_api_key') || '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';
        }
        return localStorage.getItem(`${provider}_api_key`) || '';
    }

    async fetchAICompletion(userMessage) {
        if (this.provider === 'demo') {
            return this.getMockStartupResponse(userMessage);
        }

        const activeKey = this.getApiKeyForProvider(this.provider);
        if (!activeKey) {
            throw new Error(`API key for ${this.provider.toUpperCase()} is missing. Enter key in Settings.`);
        }

        // Get past messages for basic context history (last 5 messages)
        const session = this.sessions.find(s => s.id === this.currentSessionId);
        const historyMessages = session ? session.messages.slice(-5) : [];
        
        if (this.provider === 'groq') {
            return this.callOpenAISeriesAPI('https://api.groq.com/openai/v1/chat/completions', activeKey, historyMessages, userMessage);
        } else if (this.provider === 'openai') {
            return this.callOpenAISeriesAPI('https://api.openai.com/v1/chat/completions', activeKey, historyMessages, userMessage);
        } else if (this.provider === 'gemini') {
            return this.callGeminiAPI(activeKey, historyMessages, userMessage);
        } else {
            throw new Error('Unsupported AI provider selected.');
        }
    }

    async callOpenAISeriesAPI(endpoint, apiKey, history, userMsg) {
        const apiMessages = [
            { role: 'system', content: this.systemPrompt },
            ...history.map(m => ({
                role: m.sender === 'user' ? 'user' : 'assistant',
                content: m.content
            })),
            { role: 'user', content: userMsg }
        ];

        const response = await fetch(endpoint, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${apiKey}`
            },
            body: JSON.stringify({
                model: this.model,
                messages: apiMessages,
                temperature: this.temperature,
                max_tokens: this.maxTokens
            })
        });

        if (!response.ok) {
            const errData = await response.json().catch(() => ({}));
            throw new Error(errData.error?.message || 'API request failed');
        }

        const data = await response.json();
        return data.choices?.[0]?.message?.content || 'No response generated.';
    }

    async callGeminiAPI(apiKey, history, userMsg) {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${this.model}:generateContent?key=${apiKey}`;
        
        const contents = [
            ...history.map(m => ({
                role: m.sender === 'user' ? 'user' : 'model',
                parts: [{ text: m.content }]
            })),
            { role: 'user', parts: [{ text: userMsg }] }
        ];

        const response = await fetch(endpoint, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                systemInstruction: {
                    parts: [{ text: this.systemPrompt }]
                },
                contents: contents,
                generationConfig: {
                    temperature: this.temperature,
                    maxOutputTokens: this.maxTokens
                }
            })
        });

        if (!response.ok) {
            const errData = await response.json().catch(() => ({}));
            throw new Error(errData.error?.message || 'Gemini API request failed');
        }

        const data = await response.json();
        return data.candidates?.[0]?.content?.parts?.[0]?.text || 'No response generated.';
    }

    addMessage(content, sender, blueprint = null, animate = true) {
        const session = this.sessions.find(s => s.id === this.currentSessionId);
        if (session) {
            session.messages.push({ sender, content, blueprint });
            this.saveSessionsToStorage();
        }
        
        this.renderMessageElement(content, sender, animate, blueprint);
    }

    showTypingIndicator() {
        const container = document.getElementById('messagesContainer');
        const indicator = document.createElement('div');
        indicator.id = 'typingIndicatorElement';
        indicator.className = 'flex items-start gap-4 animate-fade-in';
        indicator.innerHTML = `
            <div class="w-8 h-8 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-500 flex items-center justify-center shrink-0">
                <i data-lucide="bot" class="w-4.5 h-4.5"></i>
            </div>
            <div class="p-4 rounded-2xl glass-panel shadow-sm border border-slate-200 dark:border-slate-800/80 max-w-[85%]">
                <div class="flex gap-1 py-1">
                    <span class="typing-dot w-2 h-2 rounded-full bg-slate-400 dark:bg-slate-500"></span>
                    <span class="typing-dot w-2 h-2 rounded-full bg-slate-400 dark:bg-slate-500"></span>
                    <span class="typing-dot w-2 h-2 rounded-full bg-slate-400 dark:bg-slate-500"></span>
                </div>
            </div>
        `;
        container.appendChild(indicator);
        if (window.lucide) window.lucide.createIcons();
        this.scrollToBottom();
    }

    removeTypingIndicator() {
        const indicator = document.getElementById('typingIndicatorElement');
        if (indicator) indicator.remove();
    }

    scrollToBottom() {
        const scrollArea = document.getElementById('chatScrollArea');
        scrollArea.scrollTop = scrollArea.scrollHeight;
    }

    // --- Markdown Visual Formatter ---
    formatMessage(content) {
        let html = content.replace(/\r/g, '');
        
        // Escape HTML tags to prevent XSS
        if (!content.includes('Start Offline Demo Session') && !content.includes('Run Demo Consultation')) {
            html = html
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;');
        }
        
        // Safe Code Blocks storage
        const codeBlocks = [];
        html = html.replace(/```([\s\S]*?)```/g, (match, code) => {
            const id = `___CODE_BLOCK_${codeBlocks.length}___`;
            codeBlocks.push(code);
            return id;
        });

        // Inline Code backticks
        html = html.replace(/`([^`]+)`/g, '<code class="px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 rounded font-mono text-[11px] text-cyan-600 dark:text-cyan-400 border border-slate-200/50 dark:border-slate-700/50">$1</code>');

        // Headers
        html = html.replace(/^# Startup Idea\s*$/gmi, '<h1 class="font-outfit font-extrabold text-base text-cyan-600 dark:text-cyan-400 mt-4 mb-2.5 flex items-center gap-2"><i data-lucide="lightbulb" class="w-4.5 h-4.5 shrink-0"></i>Startup Idea</h1>');
        html = html.replace(/^# Estimated Budget\s*$/gmi, '<h1 class="font-outfit font-extrabold text-base text-emerald-500 dark:text-emerald-400 mt-4 mb-2.5 flex items-center gap-2"><i data-lucide="wallet" class="w-4.5 h-4.5 shrink-0"></i>Estimated Budget</h1>');
        html = html.replace(/^# MVP Features\s*$/gmi, '<h1 class="font-outfit font-extrabold text-base text-indigo-500 dark:text-indigo-400 mt-4 mb-2.5 flex items-center gap-2"><i data-lucide="target" class="w-4.5 h-4.5 shrink-0"></i>MVP Features</h1>');
        html = html.replace(/^# Recommended Tech Stack\s*$/gmi, '<h1 class="font-outfit font-extrabold text-base text-purple-500 dark:text-purple-400 mt-4 mb-2.5 flex items-center gap-2"><i data-lucide="layers" class="w-4.5 h-4.5 shrink-0"></i>Recommended Tech Stack</h1>');
        html = html.replace(/^# Revenue Model\s*$/gmi, '<h1 class="font-outfit font-extrabold text-base text-pink-500 dark:text-pink-400 mt-4 mb-2.5 flex items-center gap-2"><i data-lucide="coins" class="w-4.5 h-4.5 shrink-0"></i>Revenue Model</h1>');
        html = html.replace(/^# Launch Timeline\s*$/gmi, '<h1 class="font-outfit font-extrabold text-base text-amber-500 dark:text-amber-400 mt-4 mb-2.5 flex items-center gap-2"><i data-lucide="calendar" class="w-4.5 h-4.5 shrink-0"></i>Launch Timeline</h1>');
        html = html.replace(/^# Marketing Strategy\s*$/gmi, '<h1 class="font-outfit font-extrabold text-base text-sky-500 dark:text-sky-400 mt-4 mb-2.5 flex items-center gap-2"><i data-lucide="megaphone" class="w-4.5 h-4.5 shrink-0"></i>Marketing Strategy</h1>');
        html = html.replace(/^# Risks\s*$/gmi, '<h1 class="font-outfit font-extrabold text-base text-rose-500 dark:text-rose-400 mt-4 mb-2.5 flex items-center gap-2"><i data-lucide="alert-triangle" class="w-4.5 h-4.5 shrink-0"></i>Risks</h1>');
        html = html.replace(/^# Scaling Strategy\s*$/gmi, '<h1 class="font-outfit font-extrabold text-base text-violet-500 dark:text-violet-400 mt-4 mb-2.5 flex items-center gap-2"><i data-lucide="trending-up" class="w-4.5 h-4.5 shrink-0"></i>Scaling Strategy</h1>');

        // Generic Headings
        html = html.replace(/^## (.*?)$/gm, '<h2 class="font-outfit font-semibold text-sm text-slate-800 dark:text-slate-200 mt-3 mb-1.5">$1</h2>');

        // Bold
        html = html.replace(/\*\*([^*]+)\*\*/g, '<strong class="font-bold text-slate-900 dark:text-white">$1</strong>');
        
        // Italics
        html = html.replace(/\*([^*]+)\*/g, '<em class="text-slate-600 dark:text-slate-300">$1</em>');

        // Bullet lists
        html = html.replace(/^\s*[-*•]\s+(.*?)$/gm, '<li class="ml-4 list-disc text-sm text-slate-600 dark:text-slate-300 my-1">$1</li>');

        // Number lists
        html = html.replace(/^\s*(\d+)\.\s+(.*?)$/gm, '<li class="ml-4 list-decimal text-sm text-slate-600 dark:text-slate-300 my-1">$2</li>');

        // Line breaks
        html = html.replace(/\n/g, '<br>');

        // Restore Code blocks
        codeBlocks.forEach((code, index) => {
            const lines = code.trim().split('\n');
            let lang = 'code';
            if (lines[0] && !lines[0].includes(' ') && lines[0].length < 15) {
                lang = lines[0];
                lines.shift();
            }
            const cleanedCode = lines.join('\n');
            html = html.replace(`___CODE_BLOCK_${index}___`, `
                <pre class="bg-slate-900 text-slate-100 p-4 rounded-xl font-mono text-xs overflow-x-auto my-3 border border-slate-800/80">
                    <div class="flex justify-between items-center text-[10px] text-slate-500 mb-2 uppercase font-sans font-semibold">
                        <span>${lang}</span>
                        <button onclick="navigator.clipboard.writeText(\`${cleanedCode.replace(/`/g, '\\`').replace(/\$/g, '\\$')}\`); this.textContent='Copied!'; setTimeout(()=>this.textContent='Copy', 2000);" class="hover:text-white transition-colors">Copy</button>
                    </div><code>${cleanedCode}</code>
                </pre>
            `);
        });

        return html;
    }

    renderMessageElement(content, sender, animate = true, blueprint = null) {
        const container = document.getElementById('messagesContainer');
        const wrapper = document.createElement('div');
        wrapper.className = `flex gap-4 items-start ${sender === 'user' ? 'justify-end' : 'justify-start'} ${animate ? 'animate-fade-in' : ''}`;
        
        const avatar = document.createElement('div');
        avatar.className = `w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${
            sender === 'user' 
            ? 'bg-cyan-500/10 border-cyan-500/20 text-cyan-500 order-2' 
            : 'bg-indigo-500/10 border-indigo-500/20 text-indigo-500'
        }`;
        
        avatar.innerHTML = `<i data-lucide="${sender === 'user' ? 'user' : 'bot'}" class="w-4.5 h-4.5"></i>`;
        
        const bubble = document.createElement('div');
        bubble.className = `p-4 rounded-2xl max-w-[85%] border relative group/msg ${
            sender === 'user' 
            ? 'bg-gradient-to-tr from-cyan-500 to-indigo-600 text-white border-transparent' 
            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800/80 text-slate-700 dark:text-slate-200 shadow-sm'
        }`;

        // Create inner message body
        const msgBody = document.createElement('div');
        msgBody.className = 'markdown-body text-sm leading-relaxed whitespace-pre-wrap select-text';
        
        // Add message controls (Copy Button)
        const controls = document.createElement('div');
        controls.className = 'absolute top-2 right-2 opacity-0 group-hover/msg:opacity-100 transition-opacity flex items-center gap-1.5';
        
        const copyBtn = document.createElement('button');
        copyBtn.className = `p-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 rounded-lg transition-all border ${sender === 'user' ? 'border-transparent text-slate-800' : 'border-slate-200 dark:border-slate-700'}`;
        copyBtn.title = 'Copy message';
        copyBtn.innerHTML = '<i data-lucide="copy" class="w-3.5 h-3.5"></i>';
        
        copyBtn.addEventListener('click', () => {
            navigator.clipboard.writeText(content);
            copyBtn.innerHTML = '<i data-lucide="check" class="w-3.5 h-3.5 text-emerald-500"></i>';
            setTimeout(() => {
                copyBtn.innerHTML = '<i data-lucide="copy" class="w-3.5 h-3.5"></i>';
                if (window.lucide) window.lucide.createIcons();
            }, 2000);
            if (window.lucide) window.lucide.createIcons();
        });
        
        controls.appendChild(copyBtn);
        bubble.appendChild(controls);

        // If bot message has a structured blueprint, build tabs in message bubble
        if (sender === 'bot' && blueprint) {
            bubble.classList.add('w-full'); // stretch blueprint bubbles to fill width nicely
            const tabHeader = document.createElement('div');
            tabHeader.className = 'flex flex-wrap gap-1 border-b border-slate-200 dark:border-slate-800 pb-2 mb-3 mt-1.5';
            
            const tabs = [
                { id: 'idea', label: 'Idea & Strategy', icon: 'lightbulb' },
                { id: 'budget', label: 'Budget & Stack', icon: 'wallet' },
                { id: 'roadmap', label: 'Roadmap & Marketing', icon: 'calendar' },
                { id: 'risks', label: 'Risks & Scaling', icon: 'alert-triangle' }
            ];
            
            tabs.forEach((tab, index) => {
                const btn = document.createElement('button');
                btn.className = `flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg border transition-all ${
                    index === 0 
                    ? 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-500/20' 
                    : 'bg-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 border-transparent hover:bg-slate-100 dark:hover:bg-slate-800'
                }`;
                btn.innerHTML = `<i data-lucide="${tab.icon}" class="w-3.5 h-3.5"></i> ${tab.label}`;
                
                btn.addEventListener('click', () => {
                    tabHeader.querySelectorAll('button').forEach(b => {
                        b.className = 'flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg border bg-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 border-transparent hover:bg-slate-100 dark:hover:bg-slate-800';
                    });
                    btn.className = 'flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg border bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-500/20';
                    
                    // Switch tab content
                    this.switchMessageTab(msgBody, tab.id, blueprint);
                });
                
                tabHeader.appendChild(btn);
            });
            
            bubble.appendChild(tabHeader);
            
            // Set initial tab content
            this.switchMessageTab(msgBody, 'idea', blueprint);
        } else {
            // Normal message streaming or rendering
            if (sender === 'bot' && animate) {
                this.typeMessageEffect(content, msgBody);
            } else {
                msgBody.innerHTML = this.formatMessage(content);
            }
        }
        
        bubble.appendChild(msgBody);
        wrapper.appendChild(avatar);
        wrapper.appendChild(bubble);
        
        container.appendChild(wrapper);
        
        if (window.lucide) window.lucide.createIcons();
        this.scrollToBottom();
    }

    switchMessageTab(container, tabId, blueprint) {
        let content = '';
        if (tabId === 'idea') {
            content = `# Startup Idea\n${blueprint.idea}\n\n# Revenue Model\n${blueprint.revenue}`;
        } else if (tabId === 'budget') {
            content = `# Estimated Budget\n${blueprint.budget}\n\n# Recommended Tech Stack\n${blueprint.techStack}`;
        } else if (tabId === 'roadmap') {
            content = `# MVP Features\n${blueprint.features}\n\n# Launch Timeline\n${blueprint.timeline}\n\n# Marketing Strategy\n${blueprint.marketing}`;
        } else if (tabId === 'risks') {
            content = `# Risks\n${blueprint.risks}\n\n# Scaling Strategy\n${blueprint.scaling}`;
        }
        
        container.innerHTML = this.formatMessage(content);
        if (window.lucide) window.lucide.createIcons();
    }

    typeMessageEffect(content, container) {
        const words = content.split(' ');
        let index = 0;
        
        // Dynamic batches for smooth pacing
        const totalWords = words.length;
        const batchSize = Math.max(1, Math.ceil(totalWords / 250)); // target 250 steps max
        
        const timer = setInterval(() => {
            if (index < words.length) {
                const currentText = words.slice(0, index + batchSize).join(' ');
                container.innerHTML = this.formatMessage(currentText) + '▊'; // typing cursor
                index += batchSize;
                this.scrollToBottom();
            } else {
                clearInterval(timer);
                container.innerHTML = this.formatMessage(content); // final render
                this.scrollToBottom();
                if (window.lucide) window.lucide.createIcons();
            }
        }, 15);
    }

    // --- Custom Blueprint Regex Parser ---
    parseBlueprint(text) {
        const sanitized = text.replace(/\r/g, '');
        const patterns = {
            idea: /# Startup Idea\s*([\s\S]*?)(?=# Estimated Budget|# MVP Features|# Recommended Tech Stack|# Revenue Model|# Launch Timeline|# Marketing Strategy|# Risks|# Scaling Strategy|$)/i,
            budget: /# Estimated Budget\s*([\s\S]*?)(?=# Startup Idea|# MVP Features|# Recommended Tech Stack|# Revenue Model|# Launch Timeline|# Marketing Strategy|# Risks|# Scaling Strategy|$)/i,
            features: /# MVP Features\s*([\s\S]*?)(?=# Startup Idea|# Estimated Budget|# Recommended Tech Stack|# Revenue Model|# Launch Timeline|# Marketing Strategy|# Risks|# Scaling Strategy|$)/i,
            techStack: /# Recommended Tech Stack\s*([\s\S]*?)(?=# Startup Idea|# Estimated Budget|# MVP Features|# Revenue Model|# Launch Timeline|# Marketing Strategy|# Risks|# Scaling Strategy|$)/i,
            revenue: /# Revenue Model\s*([\s\S]*?)(?=# Startup Idea|# Estimated Budget|# MVP Features|# Recommended Tech Stack|# Launch Timeline|# Marketing Strategy|# Risks|# Scaling Strategy|$)/i,
            timeline: /# Launch Timeline\s*([\s\S]*?)(?=# Startup Idea|# Estimated Budget|# MVP Features|# Recommended Tech Stack|# Revenue Model|# Marketing Strategy|# Risks|# Scaling Strategy|$)/i,
            marketing: /# Marketing Strategy\s*([\s\S]*?)(?=# Startup Idea|# Estimated Budget|# MVP Features|# Recommended Tech Stack|# Revenue Model|# Launch Timeline|# Risks|# Scaling Strategy|$)/i,
            risks: /# Risks\s*([\s\S]*?)(?=# Startup Idea|# Estimated Budget|# MVP Features|# Recommended Tech Stack|# Revenue Model|# Launch Timeline|# Marketing Strategy|# Scaling Strategy|$)/i,
            scaling: /# Scaling Strategy\s*([\s\S]*?)(?=# Startup Idea|# Estimated Budget|# MVP Features|# Recommended Tech Stack|# Revenue Model|# Launch Timeline|# Marketing Strategy|# Risks|$)/i
        };

        const result = {};
        let matchedCount = 0;

        for (const [key, regex] of Object.entries(patterns)) {
            const match = sanitized.match(regex);
            if (match && match[1]) {
                result[key] = match[1].trim();
                matchedCount++;
            } else {
                result[key] = '';
            }
        }

        // We assume it's a blueprint if at least 4 of these sections are found
        return matchedCount >= 4 ? result : null;
    }

    extractStartupName(ideaText) {
        if (!ideaText) return 'My Venture';
        const match = ideaText.match(/\*\*([^*]+)\*\*/);
        if (match) return match[1].trim();
        
        const firstLine = ideaText.split('\n')[0].replace(/[#*]/g, '').trim();
        return firstLine.substring(0, 30) || 'My Venture';
    }

    // --- Active Startup Dashboard Update (Right Sidebar Sandbox) ---
    updateCanvasDashboard(blueprint) {
        const emptyState = document.getElementById('canvasEmptyState');
        const dashboard = document.getElementById('canvasDashboard');
        
        emptyState.classList.add('hidden');
        dashboard.classList.remove('hidden');

        // Extract venture details
        const name = this.extractStartupName(blueprint.idea);
        const pitchText = blueprint.idea.replace(/\*\*([^*]+)\*\*/, '').replace(/[#*]/g, '').trim();

        // Initialize state lists on the blueprint object if not already present
        if (!blueprint.mvpCheckedStates) blueprint.mvpCheckedStates = {};
        if (!blueprint.timelineStatuses) blueprint.timelineStatuses = {};
        if (!blueprint.budgetSpentStates) blueprint.budgetSpentStates = {};
        
        if (!blueprint.customBudgets) {
            const parsed = this.parseBudgetNumbers(blueprint.budget);
            blueprint.customBudgets = parsed.items;
        }
        
        if (!blueprint.customTechStack) {
            blueprint.customTechStack = this.parseTechTags(blueprint.techStack);
        }
        
        if (!blueprint.customMvpFeatures) {
            blueprint.customMvpFeatures = this.parseListChecklist(blueprint.features);
        }
        
        if (!blueprint.customTimeline) {
            blueprint.customTimeline = this.parseTimelineStages(blueprint.timeline);
        }

        // 1. Compile Budget Estimations HTML
        let totalBudget = blueprint.customBudgets.reduce((sum, item) => sum + item.amount, 0);
        const budgetHtml = blueprint.customBudgets.length > 0 ? `
            <div class="space-y-3">
                <div class="flex justify-between items-center text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                    <span>Category Breakdown (Click ₹ to Edit)</span>
                    <span>Cost</span>
                </div>
                <div class="space-y-3">
                    ${blueprint.customBudgets.map((item, idx) => {
                        const percent = totalBudget > 0 ? ((item.amount / totalBudget) * 100).toFixed(0) : 0;
                        const isSpent = blueprint.budgetSpentStates[idx] === 'spent';
                        return `
                            <div class="space-y-1">
                                <div class="flex justify-between text-xs font-semibold items-center">
                                    <div class="flex items-center gap-1.5 truncate max-w-[65%]">
                                        <span class="text-slate-600 dark:text-slate-300 truncate" title="${item.label}">${item.label}</span>
                                        <button class="budget-status-btn px-1.5 py-0.5 text-[9px] font-extrabold rounded border shrink-0 transition-all ${
                                            isSpent 
                                            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 hover:bg-emerald-500/20' 
                                            : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20 hover:bg-amber-500/20'
                                        }" data-idx="${idx}">
                                            ${isSpent ? 'Spent' : 'Allocated'}
                                        </button>
                                    </div>
                                    <span class="text-slate-900 dark:text-white font-mono editable-budget-val" data-idx="${idx}" title="Click to edit cost">₹${item.amount.toLocaleString('en-IN')}</span>
                                </div>
                                <div class="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                                    <div class="h-full bg-emerald-500 rounded-full transition-all duration-500" style="width: ${percent}%"></div>
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>
                
                <!-- Quick add budget input -->
                <div class="pt-2 flex gap-1 border-t border-slate-100 dark:border-slate-800/80">
                    <input type="text" id="addBudgetLabel" placeholder="New category..." class="sandbox-input w-1/2">
                    <input type="number" id="addBudgetAmount" placeholder="₹" class="sandbox-input w-[30%]">
                    <button id="addBudgetBtn" class="flex-1 bg-emerald-500 hover:bg-emerald-600 active:scale-95 text-white rounded-lg flex items-center justify-center transition-all shadow-sm">
                        <i data-lucide="plus" class="w-3.5 h-3.5"></i>
                    </button>
                </div>

                <div class="pt-3 border-t border-slate-100 dark:border-slate-800/80 flex justify-between items-center text-xs font-extrabold">
                    <span class="text-slate-500">Total Lean Funding</span>
                    <span class="text-emerald-500 font-outfit text-sm" id="canvasBudgetTotal">₹${totalBudget.toLocaleString('en-IN')}</span>
                </div>
            </div>
        ` : `<p class="text-xs text-slate-400 italic">No cost structure found</p>`;

        // 2. Compile Tech Stack Badges HTML
        const techHtml = blueprint.customTechStack.length > 0 ? `
            <div class="space-y-3.5">
                <div class="flex flex-wrap gap-1.5 pt-1">
                    ${blueprint.customTechStack.map(tech => `
                        <span class="px-2.5 py-1 text-[11px] font-bold rounded-lg border ${tech.bg || 'bg-indigo-500/10 text-indigo-500 border-indigo-500/20'} transition-all">
                            ${tech.name}
                        </span>
                    `).join('')}
                </div>
                <!-- Quick add tech tag input -->
                <div class="flex gap-1.5">
                    <input type="text" id="addTechName" placeholder="Add Tool (e.g. Next.js)..." class="sandbox-input flex-1">
                    <button id="addTechBtn" class="px-3 bg-indigo-500 hover:bg-indigo-600 active:scale-95 text-white rounded-lg flex items-center justify-center transition-all shadow-sm">
                        <i data-lucide="plus" class="w-3.5 h-3.5"></i>
                    </button>
                </div>
            </div>
        ` : `<p class="text-xs text-slate-400 italic">No tech recommendations found</p>`;

        // 3. Compile MVP Checklist HTML
        const mvpHtml = blueprint.customMvpFeatures.length > 0 ? `
            <div class="space-y-3.5">
                <ul class="space-y-2.5">
                    ${blueprint.customMvpFeatures.map((item, idx) => {
                        const isChecked = blueprint.mvpCheckedStates[idx] || false;
                        return `
                            <li class="flex items-start gap-2.5">
                                <input type="checkbox" id="canvas-mvp-${idx}" data-idx="${idx}" class="mvp-checkbox w-4 h-4 mt-0.5 rounded border-slate-300 dark:border-slate-700 text-cyan-600 focus:ring-cyan-500/40 cursor-pointer" ${isChecked ? 'checked' : ''}>
                                <label for="canvas-mvp-${idx}" class="text-xs text-slate-600 dark:text-slate-300 select-none cursor-pointer leading-tight font-medium ${isChecked ? 'sandbox-checked' : ''}">${item}</label>
                            </li>
                        `;
                    }).join('')}
                </ul>
                <!-- Quick add MVP feature input -->
                <div class="flex gap-1.5 pt-1.5 border-t border-slate-100 dark:border-slate-800/80">
                    <input type="text" id="addMvpFeature" placeholder="Add custom feature..." class="sandbox-input flex-1">
                    <button id="addMvpBtn" class="px-3 bg-cyan-500 hover:bg-cyan-600 active:scale-95 text-white rounded-lg flex items-center justify-center transition-all shadow-sm">
                        <i data-lucide="plus" class="w-3.5 h-3.5"></i>
                    </button>
                </div>
            </div>
        ` : `<p class="text-xs text-slate-400 italic">No MVP features listed</p>`;

        // 4. Compile Timeline Stages HTML
        const timelineHtml = blueprint.customTimeline.length > 0 ? `
            <div class="relative pl-1 space-y-4">
                <div class="flex items-center justify-between text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-1">
                    <span>Timeline Stages</span>
                    <span>Click Node to Toggle Status</span>
                </div>
                ${blueprint.customTimeline.map((step, idx) => {
                    const status = blueprint.timelineStatuses[idx] || 'planned';
                    let dotClass = 'timeline-dot-planned';
                    let statusLabel = 'Planned';
                    let statusColor = 'text-slate-400';
                    
                    if (status === 'progress') {
                        dotClass = 'timeline-dot-progress';
                        statusLabel = 'In Progress';
                        statusColor = 'text-indigo-500 dark:text-indigo-400 font-bold';
                    } else if (status === 'completed') {
                        dotClass = 'timeline-dot-completed';
                        statusLabel = 'Completed';
                        statusColor = 'text-emerald-500 dark:text-emerald-400 font-bold';
                    }
                    
                    return `
                        <div class="timeline-step timeline-clickable-area cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/30 p-1.5 rounded-lg transition-all" data-idx="${idx}">
                            <span class="timeline-dot ${dotClass}"></span>
                            <div class="flex justify-between items-start gap-2">
                                <h4 class="text-xs font-bold text-slate-900 dark:text-white leading-none mb-1 pr-2">${step.label}</h4>
                                <span class="text-[9px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800/60 leading-none ${statusColor}">${statusLabel}</span>
                            </div>
                            <p class="text-[11px] text-slate-500 dark:text-slate-400 leading-normal mt-1">${step.desc}</p>
                        </div>
                    `;
                }).join('')}
            </div>
        ` : `<p class="text-xs text-slate-400 italic">No timeline breakdown found</p>`;

        // Compile Sandbox Canvas Layout
        dashboard.innerHTML = `
            <!-- Startup Header -->
            <div class="p-4 bg-gradient-to-tr from-cyan-500/5 to-indigo-500/5 border border-cyan-500/10 rounded-2xl flex flex-col gap-2 shadow-sm">
                <div class="flex items-center gap-2">
                    <span class="text-2xl">${this.getVentureEmoji(name)}</span>
                    <h3 class="font-outfit font-extrabold text-slate-900 dark:text-white text-base leading-tight truncate">${name}</h3>
                </div>
                <p class="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-3 leading-normal">${pitchText}</p>
            </div>

            <!-- Budget Box -->
            <div class="visual-card relative">
                <h4 class="text-xs font-extrabold font-outfit uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-3 flex items-center gap-1.5">
                    <i data-lucide="wallet" class="w-4 h-4 text-emerald-500"></i> Lean Budget Breakdown
                </h4>
                ${budgetHtml}
            </div>

            <!-- Tech Stack Box -->
            <div class="visual-card">
                <h4 class="text-xs font-extrabold font-outfit uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-2.5 flex items-center gap-1.5">
                    <i data-lucide="layers" class="w-4 h-4 text-indigo-500"></i> Recommended Stack
                </h4>
                ${techHtml}
            </div>

            <!-- MVP Feature Checklist -->
            <div class="visual-card">
                <h4 class="text-xs font-extrabold font-outfit uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-3 flex items-center gap-1.5">
                    <i data-lucide="check-square" class="w-4 h-4 text-cyan-500"></i> Launch MVP Scope
                </h4>
                ${mvpHtml}
            </div>

            <!-- Launch Timeline Timeline -->
            <div class="visual-card">
                <h4 class="text-xs font-extrabold font-outfit uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-4.5 flex items-center gap-1.5">
                    <i data-lucide="calendar" class="w-4 h-4 text-amber-500"></i> Launch Timeline Roadmap
                </h4>
                ${timelineHtml}
            </div>
            
            <!-- Risk & Mitigation Summary -->
            <div class="visual-card">
                <h4 class="text-xs font-extrabold font-outfit uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-3 flex items-center gap-1.5">
                    <i data-lucide="alert-triangle" class="w-4 h-4 text-rose-500"></i> Risk Assessment
                </h4>
                <div class="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed max-h-36 overflow-y-auto pr-1 select-text">
                    ${this.formatMessage(blueprint.risks)}
                </div>
            </div>
        `;

        if (window.lucide) window.lucide.createIcons();
        this.bindSandboxEventListeners(blueprint);
    }

    // --- Interactive Sandbox Actions & Persistence ---
    bindSandboxEventListeners(blueprint) {
        const dashboard = document.getElementById('canvasDashboard');
        if (!dashboard) return;

        // 1. Budget item click to edit cost
        dashboard.querySelectorAll('.editable-budget-val').forEach(el => {
            el.addEventListener('click', (e) => {
                const idx = parseInt(el.getAttribute('data-idx'));
                const currentVal = blueprint.customBudgets[idx].amount;
                const newValStr = prompt(`Enter new amount for ${blueprint.customBudgets[idx].label}:`, currentVal);
                if (newValStr !== null) {
                    const newVal = parseFloat(newValStr.replace(/,/g, ''));
                    if (!isNaN(newVal) && newVal >= 0) {
                        blueprint.customBudgets[idx].amount = newVal;
                        this.saveSessionsToStorage();
                        this.updateCanvasDashboard(blueprint);
                    }
                }
            });
        });

        // 2. Budget status Spent vs Allocated toggle
        dashboard.querySelectorAll('.budget-status-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const idx = parseInt(btn.getAttribute('data-idx'));
                const current = blueprint.budgetSpentStates[idx] || 'allocated';
                blueprint.budgetSpentStates[idx] = current === 'allocated' ? 'spent' : 'allocated';
                this.saveSessionsToStorage();
                this.updateCanvasDashboard(blueprint);
            });
        });

        // 3. Add custom budget category
        const addBudgetBtn = dashboard.querySelector('#addBudgetBtn');
        if (addBudgetBtn) {
            addBudgetBtn.addEventListener('click', () => {
                const labelInput = dashboard.querySelector('#addBudgetLabel');
                const amountInput = dashboard.querySelector('#addBudgetAmount');
                const label = labelInput.value.trim();
                const amount = parseFloat(amountInput.value);
                if (label && !isNaN(amount)) {
                    blueprint.customBudgets.push({ label, amount });
                    this.saveSessionsToStorage();
                    this.updateCanvasDashboard(blueprint);
                } else {
                    alert('Please enter a valid category label and budget cost.');
                }
            });
        }

        // 4. Add custom tech badge
        const addTechBtn = dashboard.querySelector('#addTechBtn');
        if (addTechBtn) {
            addTechBtn.addEventListener('click', () => {
                const nameInput = dashboard.querySelector('#addTechName');
                const name = nameInput.value.trim();
                if (name) {
                    blueprint.customTechStack.push({
                        name,
                        bg: 'bg-indigo-500/10 text-indigo-500 border-indigo-500/20'
                    });
                    this.saveSessionsToStorage();
                    this.updateCanvasDashboard(blueprint);
                }
            });
        }

        // 5. MVP features check toggle
        dashboard.querySelectorAll('.mvp-checkbox').forEach(chk => {
            chk.addEventListener('change', (e) => {
                const idx = parseInt(chk.getAttribute('data-idx'));
                blueprint.mvpCheckedStates[idx] = chk.checked;
                this.saveSessionsToStorage();
                
                const label = dashboard.querySelector(`label[for="canvas-mvp-${idx}"]`);
                if (label) {
                    if (chk.checked) label.classList.add('sandbox-checked');
                    else label.classList.remove('sandbox-checked');
                }
            });
        });

        // 6. MVP features custom add
        const addMvpBtn = dashboard.querySelector('#addMvpBtn');
        if (addMvpBtn) {
            addMvpBtn.addEventListener('click', () => {
                const featInput = dashboard.querySelector('#addMvpFeature');
                const feat = featInput.value.trim();
                if (feat) {
                    blueprint.customMvpFeatures.push(feat);
                    this.saveSessionsToStorage();
                    this.updateCanvasDashboard(blueprint);
                }
            });
        }

        // 7. Timeline status toggle cycle
        dashboard.querySelectorAll('.timeline-clickable-area').forEach(el => {
            el.addEventListener('click', () => {
                const idx = parseInt(el.getAttribute('data-idx'));
                const current = blueprint.timelineStatuses[idx] || 'planned';
                let next = 'planned';
                if (current === 'planned') next = 'progress';
                else if (current === 'progress') next = 'completed';
                
                blueprint.timelineStatuses[idx] = next;
                this.saveSessionsToStorage();
                this.updateCanvasDashboard(blueprint);
            });
        });
    }

    getVentureEmoji(name) {
        const lower = name.toLowerCase();
        if (lower.includes('chat') || lower.includes('ai') || lower.includes('bot') || lower.includes('agent')) return '🤖';
        if (lower.includes('pay') || lower.includes('finance') || lower.includes('money') || lower.includes('cash') || lower.includes('wallet')) return '💰';
        if (lower.includes('shop') || lower.includes('store') || lower.includes('market') || lower.includes('commerce')) return '🛒';
        if (lower.includes('fit') || lower.includes('health') || lower.includes('med') || lower.includes('care')) return '🏥';
        if (lower.includes('food') || lower.includes('cook') || lower.includes('deliver') || lower.includes('eat')) return '🍔';
        if (lower.includes('edu') || lower.includes('learn') || lower.includes('study') || lower.includes('school')) return '🎓';
        if (lower.includes('dev') || lower.includes('code') || lower.includes('tech') || lower.includes('software')) return '💻';
        return '🚀';
    }

    parseBudgetNumbers(text) {
        const lines = text.split('\n');
        const items = [];
        let total = 0;
        
        lines.forEach(line => {
            const match = line.match(/[-*•]?\s*([^:]+):\s*\$?([\d,]+)/);
            if (match) {
                const label = match[1].replace(/[*\-#]/g, '').trim();
                const amount = parseFloat(match[2].replace(/,/g, ''));
                if (label && !isNaN(amount)) {
                    items.push({ label, amount });
                    total += amount;
                }
            }
        });

        // Simple fallback parser if pattern not matched
        if (items.length === 0) {
            lines.forEach(line => {
                const clean = line.replace(/[*\-#]/g, '').trim();
                const numMatch = clean.match(/\$?([\d,]+)/);
                if (numMatch) {
                    const amount = parseFloat(numMatch[1].replace(/,/g, ''));
                    const label = clean.replace(/\$?([\d,]+)/g, '').replace(/[:\-]/g, '').trim();
                    if (label && !isNaN(amount) && amount > 10) {
                        items.push({ label: label.substring(0, 30), amount });
                        total += amount;
                    }
                }
            });
        }
        
        return { items: items.slice(0, 6), total };
    }

    parseTechTags(text) {
        const tags = [];
        const techDictionary = [
            { name: 'React', bg: 'bg-cyan-500/10 text-cyan-500 border-cyan-500/20' },
            { name: 'Next.js', bg: 'bg-slate-900/10 dark:bg-white/10 text-slate-800 dark:text-slate-200 border-slate-500/20' },
            { name: 'Vue', bg: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' },
            { name: 'Svelte', bg: 'bg-orange-500/10 text-orange-500 border-orange-500/20' },
            { name: 'Node.js', bg: 'bg-green-500/10 text-green-500 border-green-500/20' },
            { name: 'Express', bg: 'bg-gray-500/10 text-gray-500 border-gray-500/20' },
            { name: 'Django', bg: 'bg-emerald-700/10 text-emerald-700 dark:text-emerald-400 border-emerald-700/20' },
            { name: 'FastAPI', bg: 'bg-teal-500/10 text-teal-500 border-teal-500/20' },
            { name: 'Python', bg: 'bg-blue-500/10 text-blue-500 border-blue-500/20' },
            { name: 'PostgreSQL', bg: 'bg-sky-600/10 text-sky-600 border-sky-600/20' },
            { name: 'MongoDB', bg: 'bg-emerald-600/10 text-emerald-600 border-emerald-600/20' },
            { name: 'Supabase', bg: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' },
            { name: 'Firebase', bg: 'bg-amber-500/10 text-amber-500 border-amber-500/20' },
            { name: 'Tailwind CSS', bg: 'bg-sky-400/10 text-sky-400 border-sky-400/20' },
            { name: 'OpenAI', bg: 'bg-purple-600/10 text-purple-600 border-purple-600/20' },
            { name: 'Stripe', bg: 'bg-indigo-500/10 text-indigo-500 border-indigo-500/20' },
            { name: 'Vercel', bg: 'bg-black/10 dark:bg-white/10 text-slate-800 dark:text-slate-200 border-slate-500/20' },
            { name: 'AWS', bg: 'bg-orange-400/10 text-orange-400 border-orange-400/20' }
        ];
        
        techDictionary.forEach(tech => {
            const regex = new RegExp(`\\b${tech.name.replace('.', '\\.')}\\b`, 'i');
            if (regex.test(text)) {
                tags.push(tech);
            }
        });
        
        // Fallback: split comma separated values
        if (tags.length === 0) {
            text.split(/[,;\n]/).forEach(item => {
                const name = item.replace(/[*\-#\d.]/g, '').trim();
                if (name && name.length > 1 && name.length < 20) {
                    tags.push({
                        name,
                        bg: 'bg-indigo-500/10 text-indigo-500 border-indigo-500/20'
                    });
                }
            });
        }
        
        return tags.slice(0, 8);
    }

    parseListChecklist(text) {
        return text.split('\n')
            .map(line => line.replace(/^[-*•\d+.\s]+/g, '').trim())
            .filter(cleaned => cleaned.length > 4)
            .slice(0, 6);
    }

    parseTimelineStages(text) {
        const lines = text.split('\n');
        const stages = [];
        
        lines.forEach(line => {
            const match = line.match(/(Month \d+|Week \d+|Phase \d+|Step \d+|Milestone \d+)\s*[:\-]\s*(.*)/i);
            if (match) {
                stages.push({ label: match[1].trim(), desc: match[2].trim() });
            }
        });
        
        // Simple fallback
        if (stages.length === 0) {
            lines.forEach(line => {
                const clean = line.replace(/[*\-#]/g, '').trim();
                if (clean && clean.length > 8) {
                    const idx = clean.search(/[:\-]/);
                    if (idx !== -1) {
                        stages.push({
                            label: clean.substring(0, idx).trim(),
                            desc: clean.substring(idx + 1).trim()
                        });
                    } else {
                        stages.push({ label: 'Phase', desc: clean });
                    }
                }
            });
        }
        
        return stages.slice(0, 5);
    }

    // --- Export PDF Document compiler ---
    formatPdfContent(markdownText) {
        // Clean markdown text for PDF display
        let txt = markdownText;
        
        // Bold
        txt = txt.replace(/\*\*([^*]+)\*\*/g, '<strong style="font-weight: bold; color: #111;">$1</strong>');
        // Bullet list lines
        txt = txt.replace(/^\s*[-*•]\s+(.*?)$/gm, '<li style="margin-left: 15px; margin-bottom: 5px; list-style-type: disc;">$1</li>');
        // Numbered list lines
        txt = txt.replace(/^\s*(\d+)\.\s+(.*?)$/gm, '<li style="margin-left: 15px; margin-bottom: 5px; list-style-type: decimal;">$2</li>');
        // Breaks
        txt = txt.replace(/\n/g, '<br>');
        
        return txt;
    }

    exportBlueprintToPdf() {
        const activeSession = this.sessions.find(s => s.id === this.currentSessionId);
        if (!activeSession || activeSession.messages.length === 0) {
            alert('No consultation history available to export.');
            return;
        }
        
        // Find last message containing structured blueprint
        let lastBlueprint = null;
        for (let i = activeSession.messages.length - 1; i >= 0; i--) {
            if (activeSession.messages[i].sender === 'bot' && activeSession.messages[i].blueprint) {
                lastBlueprint = activeSession.messages[i].blueprint;
                break;
            }
        }
        
        const opt = {
            margin:       15,
            filename:     `${activeSession.title.replace(/\s+/g, '_')}_Blueprint.pdf`,
            image:        { type: 'jpeg', quality: 0.98 },
            html2canvas:  { scale: 2, useCORS: true, logging: false },
            jsPDF:        { unit: 'mm', format: 'a4', orientation: 'portrait' }
        };

        if (lastBlueprint) {
            // Build formal pitch PDF document
            const pdfDoc = document.createElement('div');
            pdfDoc.style.padding = '20px';
            pdfDoc.style.fontFamily = 'sans-serif';
            pdfDoc.style.color = '#1e293b';
            pdfDoc.style.lineHeight = '1.6';
            
            const name = this.extractStartupName(lastBlueprint.idea);

            // Format dynamic interactive sandbox items for export
            let customBudgetHtml = '';
            if (lastBlueprint.customBudgets) {
                customBudgetHtml = '<ul style="margin: 0; padding-left: 15px;">' + lastBlueprint.customBudgets.map((item, idx) => {
                    const isSpent = lastBlueprint.budgetSpentStates?.[idx] === 'spent';
                    return `<li style="margin-bottom: 5px; list-style-type: disc;"><strong>${item.label}</strong>: ₹${item.amount.toLocaleString('en-IN')} <em>(${isSpent ? 'Spent' : 'Allocated'})</em></li>`;
                }).join('') + '</ul>';
                
                const total = lastBlueprint.customBudgets.reduce((sum, item) => sum + item.amount, 0);
                customBudgetHtml += `<p style="margin-top: 10px; font-weight: bold; color: #059669;">Total Adjusted Lean Funding: ₹${total.toLocaleString('en-IN')}</p>`;
            } else {
                customBudgetHtml = this.formatPdfContent(lastBlueprint.budget);
            }

            let customFeaturesHtml = '';
            if (lastBlueprint.customMvpFeatures) {
                customFeaturesHtml = '<ul style="margin: 0; padding-left: 15px;">' + lastBlueprint.customMvpFeatures.map((item, idx) => {
                    const isChecked = lastBlueprint.mvpCheckedStates?.[idx];
                    return `<li style="margin-bottom: 5px; list-style-type: disc; ${isChecked ? 'text-decoration: line-through; color: #94a3b8;' : ''}">${item} ${isChecked ? '✓ (Completed)' : ''}</li>`;
                }).join('') + '</ul>';
            } else {
                customFeaturesHtml = this.formatPdfContent(lastBlueprint.features);
            }

            let customTechHtml = '';
            if (lastBlueprint.customTechStack) {
                customTechHtml = '<p style="margin: 0; line-height: 1.8;">' + lastBlueprint.customTechStack.map(item => `<span style="display: inline-block; background: #e0f2fe; color: #0369a1; padding: 3px 8px; border-radius: 5px; font-size: 11px; margin-right: 5px; margin-bottom: 5px; font-weight: bold; border: 1px solid #bae6fd;">${item.name}</span>`).join('') + '</p>';
            } else {
                customTechHtml = this.formatPdfContent(lastBlueprint.techStack);
            }

            let customTimelineHtml = '';
            if (lastBlueprint.customTimeline) {
                customTimelineHtml = '<div style="display: flex; flex-direction: column; gap: 10px;">' + lastBlueprint.customTimeline.map((item, idx) => {
                    const status = lastBlueprint.timelineStatuses?.[idx] || 'planned';
                    const statusLabel = status === 'completed' ? 'Completed' : status === 'progress' ? 'In Progress' : 'Planned';
                    const color = status === 'completed' ? '#10b981' : status === 'progress' ? '#6366f1' : '#64748b';
                    return `<div style="padding-left: 10px; border-left: 3px solid ${color};"><strong>${item.label}</strong>: ${item.desc} <span style="font-size: 10px; font-weight: bold; color: ${color}; text-transform: uppercase;">[${statusLabel}]</span></div>`;
                }).join('') + '</div>';
            } else {
                customTimelineHtml = this.formatPdfContent(lastBlueprint.timeline);
            }
            
            pdfDoc.innerHTML = `
                <div style="border-bottom: 2px solid #0891b2; padding-bottom: 15px; margin-bottom: 25px; text-align: center;">
                    <span style="font-size: 32px; display: block; margin-bottom: 5px;">🚀</span>
                    <h1 style="font-size: 26px; font-weight: bold; margin: 0; color: #0f172a; text-transform: uppercase;">Startup Pitch Blueprint</h1>
                    <h2 style="font-size: 18px; margin: 5px 0 0 0; color: #0891b2;">Venture: ${name}</h2>
                    <p style="font-size: 11px; margin: 5px 0 0 0; color: #64748b;">Prepared by StartupAI Consultant • Date: ${new Date().toLocaleDateString()}</p>
                </div>
                
                <div style="margin-bottom: 20px;">
                    <h3 style="font-size: 15px; color: #0891b2; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; margin-top: 15px; font-weight: bold;">1. Startup Concept & Pitch</h3>
                    <div style="font-size: 12.5px; color: #334155; padding-top: 5px;">${this.formatPdfContent(lastBlueprint.idea)}</div>
                </div>
                
                <div style="margin-bottom: 20px;">
                    <h3 style="font-size: 15px; color: #0891b2; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; margin-top: 15px; font-weight: bold;">2. Estimated Budget Plan</h3>
                    <div style="font-size: 12.5px; color: #334155; padding-top: 5px;">${customBudgetHtml}</div>
                </div>

                <div style="margin-bottom: 20px;">
                    <h3 style="font-size: 15px; color: #0891b2; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; margin-top: 15px; font-weight: bold;">3. MVP Features Checklist</h3>
                    <div style="font-size: 12.5px; color: #334155; padding-top: 5px;">${customFeaturesHtml}</div>
                </div>

                <div style="margin-bottom: 20px;">
                    <h3 style="font-size: 15px; color: #0891b2; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; margin-top: 15px; font-weight: bold;">4. Recommended Tech Stack</h3>
                    <div style="font-size: 12.5px; color: #334155; padding-top: 5px;">${customTechHtml}</div>
                </div>

                <div style="margin-bottom: 20px; page-break-before: always;">
                    <h3 style="font-size: 15px; color: #0891b2; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; margin-top: 15px; font-weight: bold;">5. Revenue Strategy & Model</h3>
                    <div style="font-size: 12.5px; color: #334155; padding-top: 5px;">${this.formatPdfContent(lastBlueprint.revenue)}</div>
                </div>

                <div style="margin-bottom: 20px;">
                    <h3 style="font-size: 15px; color: #0891b2; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; margin-top: 15px; font-weight: bold;">6. Launch Timeline & Roadmap</h3>
                    <div style="font-size: 12.5px; color: #334155; padding-top: 5px;">${customTimelineHtml}</div>
                </div>

                <div style="margin-bottom: 20px;">
                    <h3 style="font-size: 15px; color: #0891b2; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; margin-top: 15px; font-weight: bold;">7. Low-Cost Marketing Strategy</h3>
                    <div style="font-size: 12.5px; color: #334155; padding-top: 5px;">${this.formatPdfContent(lastBlueprint.marketing)}</div>
                </div>

                <div style="margin-bottom: 20px;">
                    <h3 style="font-size: 15px; color: #0891b2; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; margin-top: 15px; font-weight: bold;">8. Key Risks & Mitigations</h3>
                    <div style="font-size: 12.5px; color: #334155; padding-top: 5px;">${this.formatPdfContent(lastBlueprint.risks)}</div>
                </div>

                <div style="margin-bottom: 20px;">
                    <h3 style="font-size: 15px; color: #0891b2; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; margin-top: 15px; font-weight: bold;">9. Long-term Scaling Strategy</h3>
                    <div style="font-size: 12.5px; color: #334155; padding-top: 5px;">${this.formatPdfContent(lastBlueprint.scaling)}</div>
                </div>
            `;
            
            html2pdf().from(pdfDoc).set(opt).save();
        } else {
            // Just export current chat messages transcript
            const pdfDoc = document.createElement('div');
            pdfDoc.style.padding = '20px';
            pdfDoc.style.fontFamily = 'sans-serif';
            pdfDoc.style.color = '#1e293b';
            pdfDoc.style.lineHeight = '1.5';
            
            pdfDoc.innerHTML = `
                <div style="border-bottom: 2px solid #6366f1; padding-bottom: 15px; margin-bottom: 25px;">
                    <h1 style="font-size: 24px; font-weight: bold; margin: 0; color: #0f172a;">StartupAI Consultation Log</h1>
                    <p style="font-size: 11px; margin: 5px 0 0 0; color: #64748b;">Session: ${activeSession.title} • Date: ${new Date().toLocaleDateString()}</p>
                </div>
                <div style="display: flex; flex-direction: column; gap: 15px;">
                    ${activeSession.messages.map(msg => `
                        <div style="padding: 12px; border-left: 3.5px solid ${msg.sender === 'user' ? '#06b6d4' : '#6366f1'}; background-color: #f8fafc; border-radius: 0 8px 8px 0;">
                            <strong style="font-size: 10px; color: ${msg.sender === 'user' ? '#0891b2' : '#4f46e5'}; text-transform: uppercase; font-weight: 800;">
                                ${msg.sender === 'user' ? 'Founder' : 'AI Startup Consultant'}
                            </strong>
                            <div style="font-size: 12.5px; margin-top: 5px; white-space: pre-wrap; color: #334155;">
                                ${this.formatPdfContent(msg.content)}
                            </div>
                        </div>
                    `).join('')}
                </div>
            `;
            
            html2pdf().from(pdfDoc).set(opt).save();
        }
    }

    // --- Settings Modal Actions ---
    openSettingsModal() {
        document.getElementById('settingsModal').classList.remove('hidden');
        
        const providerSel = document.getElementById('providerInput');
        providerSel.value = this.provider;
        
        this.updateSettingsModalForProvider(this.provider);
        
        document.getElementById('modelInput').value = this.model;
        document.getElementById('temperatureInput').value = this.temperature;
        document.getElementById('tempValue').textContent = this.temperature;
        document.getElementById('tokensInput').value = this.maxTokens;
        document.getElementById('tokensValue').textContent = this.maxTokens;
    }

    updateSettingsModalForProvider(provider) {
        const keyLabel = document.getElementById('apiKeyLabel');
        const keyInput = document.getElementById('apiKeyInput');
        const modelInput = document.getElementById('modelInput');
        
        // Clear models list
        modelInput.innerHTML = '';
        
        const models = PROVIDER_MODELS[provider] || [];
        models.forEach(m => {
            const opt = document.createElement('option');
            opt.value = m.value;
            opt.textContent = m.label;
            modelInput.appendChild(opt);
        });
        
        if (provider === 'groq') {
            keyLabel.textContent = 'Groq API Key';
            keyInput.placeholder = 'gsk-...';
            keyInput.disabled = false;
            keyInput.value = localStorage.getItem('groq_api_key') || '';
        } else if (provider === 'openai') {
            keyLabel.textContent = 'OpenAI API Key';
            keyInput.placeholder = 'sk-...';
            keyInput.disabled = false;
            keyInput.value = localStorage.getItem('openai_api_key') || '';
        } else if (provider === 'gemini') {
            keyLabel.textContent = 'Google Gemini API Key';
            keyInput.placeholder = 'AIzaSy...';
            keyInput.disabled = false;
            keyInput.value = localStorage.getItem('gemini_api_key') || '';
        } else if (provider === 'demo') {
            keyLabel.textContent = 'API Key (Not Required for Demo)';
            keyInput.placeholder = 'Demo Mode active - key ignored';
            keyInput.disabled = true;
            keyInput.value = '';
        }
    }

    closeSettingsModal() {
        document.getElementById('settingsModal').classList.add('hidden');
    }

    saveSettings() {
        const provider = document.getElementById('providerInput').value;
        const apiKey = document.getElementById('apiKeyInput').value.trim();
        const model = document.getElementById('modelInput').value;
        const temperature = parseFloat(document.getElementById('temperatureInput').value);
        const maxTokens = parseInt(document.getElementById('tokensInput').value);

        // Store provider specific key
        if (provider !== 'demo') {
            if (apiKey) {
                localStorage.setItem(`${provider}_api_key`, apiKey);
            } else {
                localStorage.removeItem(`${provider}_api_key`);
            }
        }

        this.provider = provider;
        this.model = model;
        this.temperature = temperature;
        this.maxTokens = maxTokens;
        
        // Default Key Fallback for Groq
        if (provider === 'groq') {
            this.apiKey = apiKey || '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';
        } else {
            this.apiKey = apiKey;
        }

        localStorage.setItem('ai_provider', provider);
        localStorage.setItem('ai_model', model);
        localStorage.setItem('temperature', temperature.toString());
        localStorage.setItem('max_tokens', maxTokens.toString());

        alert('Consultant configuration successfully updated!');
        this.closeSettingsModal();
        
        // Update welcome footer text dynamically
        const welcomeTextSpan = document.querySelector('footer p strong');
        if (welcomeTextSpan) {
            welcomeTextSpan.textContent = model;
        }
    }

    loadSettings() {
        const storedProvider = localStorage.getItem('ai_provider');
        const storedModel = localStorage.getItem('ai_model');
        const storedTemp = localStorage.getItem('temperature');
        const storedTokens = localStorage.getItem('max_tokens');

        if (storedProvider) this.provider = storedProvider;
        this.apiKey = this.getApiKeyForProvider(this.provider);
        
        if (storedModel) this.model = storedModel;
        else if (PROVIDER_MODELS[this.provider]) this.model = PROVIDER_MODELS[this.provider][0].value;
        
        if (storedTemp) this.temperature = parseFloat(storedTemp);
        if (storedTokens) this.maxTokens = parseInt(storedTokens);
    }

    triggerDemoResponse() {
        this.isLoading = true;
        this.showTypingIndicator();
        
        setTimeout(() => {
            this.removeTypingIndicator();
            const demoResponse = this.getMockStartupResponse('');
            const parsedBlueprint = this.parseBlueprint(demoResponse);
            this.addMessage(demoResponse, 'bot', parsedBlueprint);
            
            if (parsedBlueprint) {
                this.updateCanvasDashboard(parsedBlueprint);
                this.toggleCanvasView(true);
                
                const currentSession = this.sessions.find(s => s.id === this.currentSessionId);
                if (currentSession) {
                    currentSession.title = "FitTrack AI Consult";
                    this.saveSessionsToStorage();
                    this.renderSessionHistoryList();
                    document.getElementById('currentSessionTitle').textContent = currentSession.title;
                }
            }
            this.isLoading = false;
        }, 1500);
    }

    getMockStartupResponse(query = '') {
        const lower = query.toLowerCase();
        
        if (lower.includes('saas') || lower.includes('project') || lower.includes('remote') || lower.includes('manager')) {
            return `# Startup Idea
**SyncBoard** is a collaborative productivity SaaS designed specifically for remote product teams. It integrates video huddles, visual flowchart boards, and AI task-summaries into a single visual dashboard to eliminate status meetings.

# Estimated Budget
- Collaborative Canvas UI Dev: ₹1,60,000
- Server Infrastructure (Websockets & Node): ₹64,000
- Marketing & Product Hunt Launch: ₹40,000
- Legal & Incorporation: ₹48,000
- Operational emergency buffer: ₹48,000
- Software Subscriptions (Auth0, SendGrid): ₹40,000

# MVP Features
- Real-time multiplayer visual whiteboarding
- One-click Slack & Microsoft Teams integrations
- Weekly visual standup auto-generator
- Collapsible text tasks and gantt chart links
- Secure user authentication and group roles

# Recommended Tech Stack
- Frontend: Next.js, Tailwind CSS, Socket.io-client
- Backend Server: Node.js, Express, Socket.io
- Database: PostgreSQL, Redis
- Hosting & CDN: Vercel, Supabase Auth
- Analytics: PostHog, Segment
- Email Services: Resend

# Revenue Model
- Free tier: Up to 3 boards, 5 team members
- Pro Plan: ₹999/user/month for unlimited boards, integrations, and visual logs
- Enterprise Plan: Custom pricing for SSO, advanced security, and audits

# Launch Timeline
- Phase 1: Interactive canvas prototyping (Month 1)
- Phase 2: Websocket sync testing & database schema (Month 2)
- Phase 3: Auth configs & Slack integration (Month 3)
- Phase 4: Closed Beta with 20 teams (Month 4)
- Phase 5: Public Launch on Product Hunt (Month 5)

# Marketing Strategy
- Host a public template library on Notion and SyncBoard
- Share visual case studies and engineering build logs on LinkedIn
- Direct cold outreach to remote startup CTOs on LinkedIn

# Risks
- Risk: High real-time server costs. Mitigation: Optimize canvas updates to only send changes (diffs).
- Risk: Strong competition from Miro/Figma. Mitigation: Target niche of agile startup product sprints specifically.

# Scaling Strategy
- Implement AI workflow suggestions based on canvas layouts
- Create an open ecosystem plug-in store for developers
- Expand to offline-first native applications for tablet/desktop`;
        }
        
        if (lower.includes('marketplace') || lower.includes('handmade') || lower.includes('craft') || lower.includes('local')) {
            return `# Startup Idea
**CraftLoop** is a mobile marketplace for local artisans and makers of handmade goods. It uses location-based tracking to connect buyers with unique, handmade creations in their immediate neighborhood.

# Estimated Budget
- Mobile App Frontend Build: ₹1,76,000
- Backend Database Setup & APIs: ₹56,000
- Map Services & Geo-querying: ₹24,000
- Local Market Vendor Outreach Ads: ₹64,000
- Stripe merchant configuration & Legal: ₹32,000
- Reserve contingency fund: ₹48,000

# MVP Features
- Location-based artisan discovery map
- Simple storefront creation for vendors
- In-app messenger for buyers and makers
- Stripe payment integration with split-pay commission
- Customer reviews and rating system

# Recommended Tech Stack
- Frontend: Flutter, Dart, Google Maps SDK
- Backend Server: Firebase Cloud Functions
- Database: Firestore, Algolia (for search)
- Hosting: Firebase Hosting, Cloud Storage
- Payments: Stripe Connect (for marketplaces)
- Customer Support: Intercom Lite

# Revenue Model
- 10% commission on every transaction processed
- Vendor Premium listing at ₹1,200/month for map highlight boosts
- In-app featured banner ads for local craft events

# Launch Timeline
- Phase 1: UI screens and wireframing (Month 1)
- Phase 2: Maps SDK & Storefront logic build (Month 2)
- Phase 3: Stripe Connect testing & escrow (Month 3)
- Phase 4: Onboarding 50 local vendors in pilot city (Month 4)
- Phase 5: Launch app store campaigns (Month 5)

# Marketing Strategy
- Partner with local weekend farmers markets to onboard vendors
- Instagram video highlights showing artisans crafting their goods
- Referral discount codes (₹500 off) for first-time buyers

# Risks
- Risk: Chicken-and-egg marketplace problem. Mitigation: Focus initially on acquiring sellers first, then run buyer campaigns.
- Risk: Transaction fee leakage. Mitigation: Ban direct cash-exchange mentions in chat system.

# Scaling Strategy
- Launch nationwide shipping logistics partner panel
- Offer white-labeled inventory tools for scaling makers
- Integrate AR view for customers to project crafts in their home`;
        }

        if (lower.includes('recruit') || lower.includes('hiring') || lower.includes('job') || lower.includes('agent')) {
            return `# Startup Idea
**RecruitAI** is a B2B AI recruiting agent. It automatically screens incoming resumes, conducts initial interactive text interviews with candidate screening pools, and schedules top matches for HR managers.

# Estimated Budget
- Recruitment Dashboard Web App: ₹1,60,000
- LLM API Token initial usage limit: ₹48,000
- Cold email outreach campaigns: ₹40,000
- Legal & compliance guidelines (GDPR/AI Act): ₹56,000
- Emergency operations buffer: ₹52,000
- Server Infrastructure & databases: ₹44,000

# MVP Features
- Dynamic parsing for PDF resumes using parser APIs
- Conversational screening chatbot interviews
- Automated calendar sync for HR managers
- High-level candidate comparison matrix
- Direct CSV export of screening logs

# Recommended Tech Stack
- Frontend: React, Tailwind CSS, Vite
- Backend Server: Python, FastAPI
- LLM Pipeline: OpenAI API, LangChain
- Database: PostgreSQL, Vector database (Pinecone)
- Calendar API: Cronofy, Nylas
- Hosting: Vercel, Heroku

# Revenue Model
- Free tier: Up to 2 active job posts, 50 applicants
- Growth Plan: ₹3,999/month for 10 active posts, AI text logs, integrations
- Scale Plan: ₹15,999/month for unlimited posts, vector search history, and feedback loops

# Launch Timeline
- Phase 1: Interview script & database design (Month 1)
- Phase 2: LLM agent setup & dashboard UI (Month 2)
- Phase 3: Integration of Google Calendar (Month 3)
- Phase 4: Launching invite-only beta for 15 HR teams (Month 4)
- Phase 5: Launching general SaaS platform (Month 5)

# Marketing Strategy
- Run LinkedIn outbound outreach targeting tech recruiters
- Build a free resume feedback tool on the home page
- Publish blog articles on how to write unbiased job screeners

# Risks
- Risk: AI bias in screening algorithms. Mitigation: Enforce strict guidelines preventing parsing of age, gender, or race info.
- Risk: LLM API cost spikes. Mitigation: Implement caching for common screener scripts.

# Scaling Strategy
- Support interactive audio screening calls using voice APIs
- Add predictive analytics to map candidate longevity
- Integrate with large ATS portals like Greenhouse/Lever`;
        }

        return `# Startup Idea
**FitTrack AI** is a smart workout companion and virtual fitness coach. It leverages device cameras and lightweight computer vision to track form in real-time, providing audio corrections and adaptive rep-counting for home exercises.

# Estimated Budget
- Core UI Development: ₹1,44,000
- Computer Vision API & Cloud Server: ₹72,000
- Apple & Google Developer Accounts: ₹16,000
- Initial Marketing & Social Ads: ₹64,000
- Legal & Startup Incorporation: ₹40,000
- Contingency Emergency Fund: ₹64,000

# MVP Features
- Real-time pose tracking for squat, pushup, and plank form validation
- Audio coaching cues and automatic rep logging
- Customized workout generator based on initial assessment
- Weekly progress tracker and streak analytics dashboard
- Clean user profile with goal settings

# Recommended Tech Stack
- Frontend: React Native, Expo, Tailwind CSS
- Computer Vision: TensorFlow.js, Mediapipe
- Backend API: Node.js, Express, Fastify
- Database & Auth: Supabase, PostgreSQL
- Hosting & Analytics: Vercel, AWS S3
- Payments & Subscriptions: Stripe

# Revenue Model
- Freemium basic tracking with standard ads
- Premium subscription at ₹799/month for real-time coach feedback and unlimited exercises
- B2B partnerships with local gym chains offering it as a value-add perk

# Launch Timeline
- Phase 1: Planning & UI/UX Design (Month 1)
- Phase 2: CV Form Model training & integration (Month 2)
- Phase 3: Core App builds & Auth configurations (Month 3)
- Phase 4: Beta testing with 100 user pilots (Month 4)
- Phase 5: Launch campaign & App Store submissions (Month 5)

# Marketing Strategy
- Launch micro-influencer fitness challenge on TikTok and Instagram
- Build a weight-loss challenge landing page with interactive tool
- Share progress updates and behind-the-scenes build logs on Twitter/X

# Risks
- Risk: Computer vision latency on older phone processors. Mitigation: Process frames locally on device at lower resolution (30fps limit).
- Risk: High churn rates common in fitness apps. Mitigation: Gamification loops (streaks, badges, community leaderboards).

# Scaling Strategy
- Integrate wearable integrations (Apple Watch, Garmin, Fitbit)
- Open a marketplace for certified personal trainers to run virtual classes
- Expand into physical rehabilitation tracking with medical advisors`;
    }
}

// Initialize Chatbot when document loads
document.addEventListener('DOMContentLoaded', () => {
    window.chatBot = new StartupChatBot();
});
