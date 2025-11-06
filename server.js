const express = require('express');
const multer = require('multer');
const axios = require('axios');
const cors = require('cors');
const path = require('path');
const FormData = require('form-data');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;
const API_KEY = process.env.API_KEY;
const API_BASE_URL = 'https://api2.bankstatementconverter.com/api/v1';

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Configure multer for file uploads
const upload = multer({ 
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 } // 10MB limit
});

// Helper function to sleep
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// Helper function to check upload status
async function checkUploadStatus(uuid) {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/BankStatement/status`,
      [uuid],
      {
        headers: {
          'Authorization': API_KEY,
          'Content-Type': 'application/json'
        }
      }
    );
    return response.data[0];
  } catch (error) {
    throw new Error(`Status check failed: ${error.message}`);
  }
}

// Helper function to wait for processing to complete
async function waitForReady(uuid, maxAttempts = 30) {
  for (let i = 0; i < maxAttempts; i++) {
    const status = await checkUploadStatus(uuid);
    if (status.state === 'READY') {
      return status;
    }
    if (status.state === 'ERROR') {
      throw new Error('Processing failed');
    }
    await sleep(10000); // Wait 10 seconds before next check
  }
  throw new Error('Processing timeout');
}

// Helper function to analyze transactions
function analyzeTransactions(transactions) {
  const analyzed = transactions.map(transaction => {
    const amount = parseFloat(transaction.amount);
    // Credits add money (positive amounts), Debits take money (negative amounts)
    const isCredit = amount < 0;
    const isDebit = amount > 0;
    
    // Determine if this might be income
    // Income sources typically have positive amounts (credits that add money) and keywords
    const description = (transaction.description || '').toLowerCase();
    const incomeKeywords = [
      'salary', 'payroll', 'paycheck', 'wage', 'income', 'deposit',
      'direct deposit', 'transfer from', 'payment received', 'reimbursement',
      'refund', 'interest', 'dividend', 'bonus', 'commission'
    ];
    
    const isPotentialIncome = isCredit && incomeKeywords.some(keyword => 
      description.includes(keyword)
    );
    
    return {
      ...transaction,
      amount: amount,
      type: isCredit ? 'credit' : 'debit',
      isPotentialIncome: isPotentialIncome,
      incomeScore: isPotentialIncome ? calculateIncomeScore(description, amount) : 0
    };
  });
  
  // Sort by income score (highest first)
  analyzed.sort((a, b) => b.incomeScore - a.incomeScore);
  
  return analyzed;
}

// Helper function to calculate income score
function calculateIncomeScore(description, amount) {
  let score = 0;
  
  // Higher amounts are more likely to be income
  if (amount > 1000) score += 30;
  else if (amount > 500) score += 20;
  else if (amount > 100) score += 10;
  
  // Keywords boost score
  const strongIncomeKeywords = ['salary', 'payroll', 'paycheck', 'direct deposit'];
  const moderateIncomeKeywords = ['wage', 'income', 'payment received', 'bonus'];
  
  if (strongIncomeKeywords.some(k => description.includes(k))) score += 50;
  else if (moderateIncomeKeywords.some(k => description.includes(k))) score += 30;
  
  // Regular patterns suggest income
  if (description.includes('regular') || description.includes('monthly')) score += 15;
  
  return score;
}

// Upload endpoint
app.post('/api/upload', upload.single('pdf'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No PDF file provided' });
    }

    // Create FormData for API
    const formData = new FormData();
    formData.append('file', req.file.buffer, {
      filename: req.file.originalname,
      contentType: req.file.mimetype
    });

    // Upload to Bank Statement Converter API
    const uploadResponse = await axios.post(
      `${API_BASE_URL}/BankStatement`,
      formData,
      {
        headers: {
          'Authorization': API_KEY,
          ...formData.getHeaders()
        }
      }
    );

    const uploadResult = uploadResponse.data[0];
    
    // If processing is needed, wait for it
    if (uploadResult.state === 'PROCESSING') {
      const readyStatus = await waitForReady(uploadResult.uuid);
      res.json({ 
        uuid: readyStatus.uuid,
        filename: readyStatus.filename,
        state: readyStatus.state
      });
    } else {
      res.json(uploadResult);
    }
  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({ 
      error: 'Upload failed', 
      message: error.response?.data?.message || error.message 
    });
  }
});

// Convert endpoint
app.post('/api/convert', async (req, res) => {
  try {
    const { uuid } = req.body;
    
    if (!uuid) {
      return res.status(400).json({ error: 'UUID is required' });
    }

    // Convert statement
    const convertResponse = await axios.post(
      `${API_BASE_URL}/BankStatement/convert?format=JSON`,
      [uuid],
      {
        headers: {
          'Authorization': API_KEY,
          'Content-Type': 'application/json'
        }
      }
    );

    const transactions = convertResponse.data[0]?.normalised || [];
    
    console.log('=== API RAW RESPONSE ===');
    console.log('Full API response:', JSON.stringify(convertResponse.data, null, 2));
    console.log('Raw transactions:', JSON.stringify(transactions, null, 2));
    console.log('Number of transactions:', transactions.length);
    
    // Analyze transactions
    const analyzed = analyzeTransactions(transactions);
    
    console.log('=== AFTER ANALYSIS ===');
    console.log('Analyzed transactions:', JSON.stringify(analyzed, null, 2));
    
    // Separate debits and credits
    const debits = analyzed.filter(t => t.type === 'debit');
    const credits = analyzed.filter(t => t.type === 'credit');
    const potentialIncome = analyzed.filter(t => t.isPotentialIncome);
    
    console.log('=== FILTERED RESULTS ===');
    console.log('Debits count:', debits.length);
    console.log('Debits:', JSON.stringify(debits, null, 2));
    console.log('Credits count:', credits.length);
    console.log('Credits:', JSON.stringify(credits, null, 2));
    console.log('Potential income count:', potentialIncome.length);
    
    // Calculate totals
    // Credits are positive (add money), Debits are negative (take money)
    const totalCredits = credits.reduce((sum, t) => sum + t.amount, 0);
    const totalDebits = debits.reduce((sum, t) => sum + Math.abs(t.amount), 0);
    const totalPotentialIncome = potentialIncome.reduce((sum, t) => sum + t.amount, 0);
    
    // Net amount: debits (add money) - credits (take money)
    const netAmount =  totalDebits - totalCredits;
    
    console.log('=== TOTALS ===');
    console.log('Total Credits (calculated):', totalCredits);
    console.log('Total Debits (calculated):', totalDebits);
    console.log('Total Potential Income:', totalPotentialIncome);
    console.log('Net Amount (calculated):', netAmount);
    
    const responseData = {
      transactions: analyzed,
      summary: {
        totalTransactions: analyzed.length,
        totalDebits: totalCredits.toFixed(2),
        totalCredits: totalDebits.toFixed(2),
        netAmount: netAmount.toFixed(2),
        potentialIncomeCount: potentialIncome.length,
        totalPotentialIncome: totalPotentialIncome.toFixed(2)
      },
      debits: credits,
      credits: debits,
      potentialIncome: potentialIncome
    };
    
    console.log('=== FINAL RESPONSE ===');
    console.log('Response summary:', JSON.stringify(responseData.summary, null, 2));
    console.log('Response debits array length:', responseData.debits.length);
    console.log('Response credits array length:', responseData.credits.length);
    
    res.json(responseData);
  } catch (error) {
    console.error('Convert error:', error);
    res.status(500).json({ 
      error: 'Conversion failed', 
      message: error.response?.data?.message || error.message 
    });
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});

