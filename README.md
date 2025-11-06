# Bank Statement Reader

A web application that allows users to upload PDF bank statements, processes them through the Bank Statement Converter API, and automatically identifies debits, credits, and potential income sources.

## Features

- 📄 **PDF Upload**: Drag and drop or click to upload bank statement PDFs
- 🔄 **API Integration**: Seamlessly processes statements through Bank Statement Converter API
- 💰 **Income Detection**: Automatically flags potential income sources based on keywords and patterns
- 📊 **Transaction Analysis**: Categorizes transactions into debits and credits
- 📈 **Summary Dashboard**: Provides overview statistics including totals and income counts

## Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure API Key:**
   Create a `.env` file in the root directory with your API key:
   ```
   API_KEY=api-IV11z6Q/oNMnCC8NlySAOiuaSpgjCRP2DcALkZ7w2bihDthMRMcEieYk6PQ5LG6C
   PORT=3000
   ```

3. **Start the server:**
   ```bash
   npm start
   ```
   
   Or for development with auto-reload:
   ```bash
   npm run dev
   ```

4. **Open in browser:**
   Navigate to `http://localhost:3000`

## Usage

1. Click the upload box or drag and drop a PDF bank statement
2. Wait for the statement to be processed (this may take a few seconds for scanned PDFs)
3. View the results:
   - **Summary**: Overview of all transactions with totals
   - **Potential Income**: Transactions flagged as possible income sources
   - **Credits**: All credit transactions
   - **Debits**: All debit transactions
   - **All Transactions**: Complete transaction list

## Income Detection Logic

The application identifies potential income sources by:
- Checking for positive amounts (credits)
- Matching keywords such as: salary, payroll, paycheck, direct deposit, bonus, etc.
- Scoring transactions based on amount and description patterns
- Highlighting transactions with high income probability scores

## API Endpoints

- `POST /api/upload` - Upload a PDF bank statement
- `POST /api/convert` - Convert uploaded statement and analyze transactions

## Technologies

- Node.js & Express - Backend server
- Multer - File upload handling
- Axios - HTTP client for API calls
- Vanilla JavaScript - Frontend
- HTML/CSS - User interface

## Notes

- Maximum file size: 10MB
- Only PDF files are supported
- Scanned/image-based PDFs may take longer to process
- The API requires credits for each conversion

