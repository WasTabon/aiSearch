let API_KEY = '';
const API_URL = 'https://openrouter.ai/api/v1/chat/completions';

const documents = [
    { id: 1, title: "Unity Game Development", content: "Unity is a cross-platform game engine developed by Unity Technologies. It supports 2D and 3D graphics, physics simulation, and provides a comprehensive toolset for game development." },
    { id: 2, title: "C# Programming", content: "C# is a modern, object-oriented programming language developed by Microsoft. It's widely used for game development in Unity and backend development with .NET framework." },
    { id: 3, title: "Backend Development", content: "Backend development involves server-side programming, database management, API creation, and handling business logic. Popular technologies include ASP.NET Core, Node.js, and Python." },
    { id: 4, title: "Game Physics", content: "Game physics simulation includes rigid body dynamics, collision detection, particle systems, and realistic movement. Unity provides built-in physics engines for both 2D and 3D games." },
    { id: 5, title: "Mobile Game Development", content: "Mobile game development requires optimization for touch controls, battery life, and varying screen sizes. Unity supports cross-platform deployment to iOS and Android." },
    { id: 6, title: "Database Technologies", content: "Modern databases include SQL databases like PostgreSQL and MySQL, and NoSQL solutions like MongoDB. Entity Framework Core provides ORM capabilities for .NET applications." },
    { id: 7, title: "API Development", content: "RESTful APIs enable communication between client and server applications. ASP.NET Core Web API provides a framework for building HTTP services that can be consumed by various clients." },
    { id: 8, title: "European Tech Market", content: "The European tech industry offers opportunities in cities like Prague, Berlin, Amsterdam, and London. The market values both game development and backend engineering skills." }
];

let documentEmbeddings = [];

function saveApiKey() {
    const keyInput = document.getElementById('apiKeyInput');
    const key = keyInput.value.trim();
    const statusDiv = document.getElementById('apiStatus');
    
    if (!key) {
        statusDiv.className = 'api-status error';
        statusDiv.textContent = '❌ Будь ласка, введіть API ключ';
        return;
    }
    
    if (!key.startsWith('sk-or-v1-')) {
        statusDiv.className = 'api-status error';
        statusDiv.textContent = '❌ Невірний формат ключа. Має починатися з "sk-or-v1-"';
        return;
    }
    
    API_KEY = key;
    localStorage.setItem('openrouter_api_key', key);
    
    statusDiv.className = 'api-status success';
    statusDiv.textContent = '✅ API ключ збережено! Тепер можна починати роботу з embeddings.';
    
    if (documentEmbeddings.length === 0) {
        initializeEmbeddings();
    }
}

function loadSavedApiKey() {
    const savedKey = localStorage.getItem('openrouter_api_key');
    if (savedKey) {
        API_KEY = savedKey;
        document.getElementById('apiKeyInput').value = savedKey;
        const statusDiv = document.getElementById('apiStatus');
        statusDiv.className = 'api-status success';
        statusDiv.textContent = '✅ API ключ завантажено з попереднього сеансу';
    }
}

function showDocumentModal(doc) {
    const modal = document.getElementById('documentModal');
    const title = document.getElementById('modalTitle');
    const content = document.getElementById('modalContent');
    
    title.textContent = doc.title;
    content.textContent = doc.content;
    
    modal.style.display = 'block';
}

function closeModal() {
    document.getElementById('documentModal').style.display = 'none';
}

window.onclick = function(event) {
    const modal = document.getElementById('documentModal');
    if (event.target == modal) {
        modal.style.display = 'none';
    }
}

async function getEmbedding(text) {
    if (!API_KEY) {
        throw new Error('API ключ не налаштовано. Будь ласка, введіть ваш OpenRouter API ключ.');
    }
    
    try {
        const response = await fetch(API_URL, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${API_KEY}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                model: 'openai/gpt-3.5-turbo',
                messages: [
                    {
                        role: 'system',
                        content: 'You are a helpful assistant that creates semantic embeddings. Return a JSON array of 10 numbers representing the semantic embedding of the text.'
                    },
                    {
                        role: 'user',
                        content: `Create a semantic embedding for: "${text}". Return ONLY a JSON array of 10 floating point numbers, nothing else.`
                    }
                ],
                temperature: 0.3
            })
        });

        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.error?.message || 'API помилка');
        }
        
        const embeddingText = data.choices[0].message.content.trim();
        const embedding = JSON.parse(embeddingText);
        
        return embedding;
    } catch (error) {
        console.error('Error getting embedding:', error);
        const words = text.toLowerCase().split(/\s+/);
        return words.slice(0, 10).map((_, i) => Math.random() * 0.5 + i * 0.1);
    }
}

function cosineSimilarity(a, b) {
    const dotProduct = a.reduce((sum, val, i) => sum + val * b[i], 0);
    const magnitudeA = Math.sqrt(a.reduce((sum, val) => sum + val * val, 0));
    const magnitudeB = Math.sqrt(b.reduce((sum, val) => sum + val * val, 0));
    return dotProduct / (magnitudeA * magnitudeB);
}

function keywordMatch(query, document) {
    const queryWords = query.toLowerCase().split(/\s+/);
    const docText = (document.title + ' ' + document.content).toLowerCase();
    
    let matches = 0;
    queryWords.forEach(word => {
        if (docText.includes(word)) {
            matches++;
        }
    });
    
    return matches / queryWords.length;
}

async function vectorSearch(query) {
    const queryEmbedding = await getEmbedding(query);
    
    const results = documentEmbeddings.map(doc => ({
        ...doc.document,
        score: cosineSimilarity(queryEmbedding, doc.embedding)
    }));
    
    results.sort((a, b) => b.score - a.score);
    return results.slice(0, 5);
}

async function hybridSearch(query) {
    const queryEmbedding = await getEmbedding(query);
    
    const results = documentEmbeddings.map(doc => {
        const vectorScore = cosineSimilarity(queryEmbedding, doc.embedding);
        const keywordScore = keywordMatch(query, doc.document);
        const hybridScore = vectorScore * 0.7 + keywordScore * 0.3;
        
        return {
            ...doc.document,
            score: hybridScore,
            vectorScore: vectorScore,
            keywordScore: keywordScore
        };
    });
    
    results.sort((a, b) => b.score - a.score);
    return results.slice(0, 5);
}

async function search() {
    const query = document.getElementById('searchQuery').value.trim();
    const searchType = document.querySelector('input[name="searchType"]:checked').value;
    const resultsDiv = document.getElementById('results');
    const searchBtn = document.getElementById('searchBtn');
    
    if (!API_KEY) {
        resultsDiv.innerHTML = '<div class="error">Будь ласка, спочатку введіть та збережіть API ключ</div>';
        return;
    }
    
    if (!query) {
        resultsDiv.innerHTML = '<div class="error">Будь ласка, введіть запит для пошуку</div>';
        return;
    }
    
    if (documentEmbeddings.length === 0) {
        resultsDiv.innerHTML = '<div class="error">Embeddings ще не готові. Зачекайте завершення ініціалізації.</div>';
        return;
    }
    
    searchBtn.disabled = true;
    resultsDiv.innerHTML = '<div class="loading"><div class="spinner"></div><p>Шукаю...</p></div>';
    
    try {
        const results = searchType === 'vector' 
            ? await vectorSearch(query)
            : await hybridSearch(query);
        
        displayResults(results, searchType);
    } catch (error) {
        resultsDiv.innerHTML = `<div class="error">Помилка пошуку: ${error.message}</div>`;
    } finally {
        searchBtn.disabled = false;
    }
}

function displayResults(results, searchType) {
    const resultsDiv = document.getElementById('results');
    
    if (results.length === 0) {
        resultsDiv.innerHTML = '<p>Нічого не знайдено</p>';
        return;
    }
    
    let html = '<div class="results">';
    
    results.forEach((result, index) => {
        html += `
            <div class="result-item">
                <h3>${index + 1}. ${result.title}</h3>
                <p>${result.content}</p>
                <div>
                    <span class="score">Релевантність: ${(result.score * 100).toFixed(1)}%</span>
                    ${searchType === 'hybrid' ? `
                        <span class="score" style="background: #28a745; margin-left: 8px;">
                            Vector: ${(result.vectorScore * 100).toFixed(1)}%
                        </span>
                        <span class="score" style="background: #ffc107; margin-left: 8px;">
                            Keyword: ${(result.keywordScore * 100).toFixed(1)}%
                        </span>
                    ` : ''}
                </div>
            </div>
        `;
    });
    
    html += '</div>';
    resultsDiv.innerHTML = html;
}

async function initializeEmbeddings() {
    console.log('Створюю embeddings для документів...');
    
    for (const doc of documents) {
        try {
            const embedding = await getEmbedding(doc.title + ' ' + doc.content);
            documentEmbeddings.push({ document: doc, embedding });
            console.log(`Embedding створено для: ${doc.title}`);
        } catch (error) {
            console.error(`Помилка створення embedding для ${doc.title}:`, error);
        }
    }
    
    console.log('Embeddings готові!');
}

async function initializeApp() {
    const grid = document.getElementById('documentsGrid');
    
    documents.forEach(doc => {
        const card = document.createElement('div');
        card.className = 'document-card';
        card.innerHTML = `
            <h3>${doc.title}</h3>
            <p>${doc.content.substring(0, 100)}...</p>
        `;
        card.onclick = () => showDocumentModal(doc);
        grid.appendChild(card);
    });
    
    document.getElementById('searchQuery').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            search();
        }
    });
    
    loadSavedApiKey();
    
    if (API_KEY) {
        await initializeEmbeddings();
    }
}

window.onload = initializeApp;
