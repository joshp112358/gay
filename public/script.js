// DOM elements
const fileInput = document.getElementById('fileInput');
const uploadBox = document.getElementById('uploadBox');
const selectedFileDiv = document.getElementById('selectedFile');
const loadingSection = document.getElementById('loadingSection');
const resultsSection = document.getElementById('resultsSection');
const errorSection = document.getElementById('errorSection');
const loadingText = document.getElementById('loadingText');
const errorText = document.getElementById('errorText');

// Upload box click handler
uploadBox.addEventListener('click', () => {
    fileInput.click();
});

// Drag and drop handlers
uploadBox.addEventListener('dragover', (e) => {
    e.preventDefault();
    uploadBox.style.borderColor = '#764ba2';
    uploadBox.style.background = '#f0f2ff';
});

uploadBox.addEventListener('dragleave', () => {
    uploadBox.style.borderColor = '#667eea';
    uploadBox.style.background = '#f8f9ff';
});

uploadBox.addEventListener('drop', (e) => {
    e.preventDefault();
    uploadBox.style.borderColor = '#667eea';
    uploadBox.style.background = '#f8f9ff';
    
    const files = e.dataTransfer.files;
    if (files.length > 0 && files[0].type === 'application/pdf') {
        handleFile(files[0]);
    } else {
        showError('Please upload a PDF file');
    }
});

// File input change handler
fileInput.addEventListener('change', (e) => {
    if (e.target.files.length > 0) {
        handleFile(e.target.files[0]);
    }
});

// Handle file selection
function handleFile(file) {
    if (file.type !== 'application/pdf') {
        showError('Please upload a PDF file');
        return;
    }
    
    if (file.size > 10 * 1024 * 1024) {
        showError('File size must be less than 10MB');
        return;
    }
    
    selectedFileDiv.textContent = `Selected: ${file.name}`;
    selectedFileDiv.classList.remove('hidden');
    
    uploadStatement(file);
}

// Upload statement
async function uploadStatement(file) {
    hideError();
    showLoading();
    hideResults();
    
    try {
        loadingText.textContent = 'Uploading statement...';
        
        const formData = new FormData();
        formData.append('pdf', file);
        
        const uploadResponse = await fetch('/api/upload', {
            method: 'POST',
            body: formData
        });
        
        if (!uploadResponse.ok) {
            const error = await uploadResponse.json();
            throw new Error(error.message || 'Upload failed');
        }
        
        const uploadResult = await uploadResponse.json();
        
        loadingText.textContent = 'Processing statement...';
        
        // Convert statement
        const convertResponse = await fetch('/api/convert', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ uuid: uploadResult.uuid })
        });
        
        if (!convertResponse.ok) {
            const error = await convertResponse.json();
            throw new Error(error.message || 'Conversion failed');
        }
        
        const data = await convertResponse.json();
        
        hideLoading();
        showResults(data);
        
    } catch (error) {
        console.error('Error:', error);
        hideLoading();
        showError(error.message || 'An error occurred while processing your statement');
    }
}

// Show loading
function showLoading() {
    loadingSection.classList.remove('hidden');
}

// Hide loading
function hideLoading() {
    loadingSection.classList.add('hidden');
}

// Show results
function showResults(data) {
    resultsSection.classList.remove('hidden');
    
    // Render all transactions
    renderTransactions(data.transactions, 'allList', false);
}

// Hide results
function hideResults() {
    resultsSection.classList.add('hidden');
}

// Render transactions
function renderTransactions(transactions, containerId, highlightIncome) {
    const container = document.getElementById(containerId);
    container.innerHTML = '';
    
    if (transactions.length === 0) {
        container.innerHTML = '<p style="text-align: center; color: #666; padding: 20px;">No transactions found</p>';
        return;
    }
    
    // Determine if this is debits tab or credits tab
    const isDebitsTab = containerId === 'debitsList';
    const isCreditsTab = containerId === 'creditsList';
    
    // Create table
    const table = document.createElement('table');
    table.className = 'transactions-table';
    
    // Create table header
    const thead = document.createElement('thead');
    thead.innerHTML = `
        <tr>
            <th>Date</th>
            <th>Description</th>
            <th style="text-align: right;">Amount</th>
        </tr>
    `;
    table.appendChild(thead);
    
    // Create table body
    const tbody = document.createElement('tbody');
    
    transactions.forEach(transaction => {
        const row = document.createElement('tr');
        
        if (transaction.isPotentialIncome && highlightIncome) {
            row.classList.add('income-flagged');
        }
        
        // Debits tab: always show + (debits are positive/add money)
        // Credits tab: always show - (credits are negative/take money)
        let amountSign, amountClass;
        if (isDebitsTab) {
            amountSign = '+';
            amountClass = 'positive';
        } else if (isCreditsTab) {
            amountSign = '-';
            amountClass = 'negative';
        } else {
            // All transactions tab: flip the sign based on type
            // Credits (type='credit') should show as - even though amount is positive
            // Debits (type='debit') should show as + even though amount is negative
            if (transaction.type === 'credit') {
                amountSign = '-';
                amountClass = 'negative';
            } else {
                amountSign = '+';
                amountClass = 'positive';
            }
        }
        
        row.innerHTML = `
            <td class="transaction-date">${transaction.date || 'N/A'}</td>
            <td class="transaction-description">
                ${transaction.description || 'No description'}
                ${transaction.isPotentialIncome ? '<span class="income-badge">💰 POTENTIAL INCOME</span>' : ''}
            </td>
            <td class="transaction-amount ${amountClass}">
                ${amountSign}$${Math.abs(transaction.amount).toFixed(2)}
            </td>
        `;
        
        tbody.appendChild(row);
    });
    
    table.appendChild(tbody);
    container.appendChild(table);
}

// Show error
function showError(message) {
    errorText.textContent = message;
    errorSection.classList.remove('hidden');
}

// Hide error
function hideError() {
    errorSection.classList.add('hidden');
}

