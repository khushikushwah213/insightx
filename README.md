# InsightX - Leadership Analytics AI

## Overview
InsightX is a conversational analytics system designed for the Techfest 2025-26. It allows users to ask natural language questions about payment transactions and receive data-backed insights with visualizations.

## Tech Stack
- **Frontend**: React (Vite) + Recharts + Glassmorphism CSS
- **Backend**: Node.js + Express
- **Data**: Synthetic 250k Transaction Dataset (CSV)
- **Engine**: Custom Rule-based NLP & In-memory Analytics

## Project Structure
- `/server`: Node.js API and Analytics Engine
- `/client`: React Frontend
- `/data`: CSV Dataset

## Setup & Running

1. **Install Dependencies** (if not done):
   ```bash
   cd server && npm install
   cd ../client && npm install
   ```

2. **Generate Data** (already done, but to regenerate):
   ```bash
   cd server
   node generate_data.js
   ```

3. **Start Server**:
   ```bash
   cd server
   node index.js
   ```
   Server runs on: `http://localhost:3000`

4. **Start Client**:
   ```bash
   cd client
   npm run dev
   ```
   Client runs on: `http://localhost:5173`

## Usage
Open the client URL. Type questions like:
- "Which transaction type has the highest failure rate?"
- "What are the peak transaction hours?"
- "How do failure rates compare between Android and iOS?"
- "What is the average transaction amount for bill payments?"

## Features
- **Data-Backed**: Real calculation on 250k rows.
- **Explainable AI**: Returns "Insight", "Explanation", and "Recommendation".
- **Visuals**: Dynamic charts based on query intent.
