# AssetPulse – IT Asset Health Monitoring System

## Project Overview
AssetPulse is an IT Asset Health Monitoring System designed to monitor system performance and manage IT assets. It collects system information such as CPU usage, memory usage, disk usage, battery status, and other hardware details. It also provides an AI-powered assistant to help identify potential system issues.

## Features
- **System Monitoring:** Tracks CPU, RAM, disk, and battery information.
- **Asset Management:** Helps manage IT asset details and assignments.
- **AI Diagnosis:** Uses an AI assistant to help identify system issues.
- **User Authentication:** Provides login and signup functionality.
- **Dashboard:** Displays system health information in an organized interface.

## Technologies Used

### Frontend
- React.js
- JavaScript (JSX)
- Vite
- CSS

### Backend
- Python
- Flask
- REST APIs

### Database
- SQLite

### Other Tools and Libraries
- Groq API
- psutil
- Socket
- Platform

## Installation and Setup

### 1. Clone the Repository
```bash
git clone https://github.com/cherylanndsouza/IT-Asset-Health-Monitoring.git
```

### 2. Navigate to the Project Folder
```bash
cd IT-Asset-Health-Monitoring
```

### 3. Backend Setup
```bash
cd backend
python -m venv venv
```

Activate the virtual environment on Windows:
```bash
venv\Scripts\activate
```

Install the required dependencies:
```bash
pip install -r requirements.txt
```

Run the backend:
```bash
python app.py
```

### 4. Frontend Setup

Open another terminal:
```bash
cd frontend
npm install
npm run dev
```

## Project Goal
The goal of AssetPulse is to simplify IT asset monitoring by providing system health information, asset management, and AI-assisted diagnosis through a user-friendly dashboard.

## Future Enhancements
- Advanced predictive maintenance.
- Improved asset tracking.
- Additional system health analytics.
- Enhanced AI-based recommendations.
