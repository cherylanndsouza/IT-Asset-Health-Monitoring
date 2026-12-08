# IT Asset Health Monitoring System (AssetPulse)

## 1. Project Overview

AssetPulse is a web-based IT Asset Health Monitoring System designed to monitor the performance and health of computers and laptops. It collects real-time hardware information and displays it through a centralized dashboard. The system calculates an overall health score, identifies potential resource issues, generates alerts, maintains monitoring history, and provides an AI-powered assistant to answer questions about the device.

## 2. Features

- **Real-Time Monitoring:** Tracks CPU usage, RAM utilization, storage, battery, page file, network speed, disk activity and system uptime.
- **Device Information:** Displays hostname, operating system, processor and CPU core details.
- **Health Score:** Calculates an overall device health score out of 100 with Healthy, Warning and Critical status levels.
- **Automatic Alerts:** Generates alerts for high CPU usage, high RAM usage and low storage.
- **Dashboard:** Displays hardware metrics using cards, progress bars and tables, with automatic updates every 5 seconds.
- **Alerts and History:** Maintains alert logs, historical readings and health score trends.
- **User Authentication:** Provides login, registration and protected dashboard access.
- **AI-Powered Assistant:** Uses the Groq API to answer questions about device health and provide recommendations.

## 3. Technologies Used

| Technology | Purpose |
|---|---|
| React 19 | Frontend user interface |
| JavaScript (JSX) | Frontend development |
| Vite 8 | Development server and build tool |
| CSS | Dashboard styling |
| Python 3.10+ | Backend programming |
| Flask 3.1.3 | Backend framework and REST API |
| psutil 7.2.2 | Hardware monitoring |
| SQLite | Database for user accounts and monitoring records |
| REST API | Communication between frontend and backend |
| Groq API | AI-powered PC support assistant |
| flask-cors | Frontend-backend communication |
| python-dotenv | Environment variable management |

## 4. System Requirements

**Hardware Requirements:**
- Dual-core processor or higher
- Minimum 4 GB RAM
- At least 1 GB free storage
- Internet connection for dependency installation and Groq AI assistant

**Software Requirements:**
- Windows 10 or Windows 11
- Python 3.10 or later
- Node.js 20.19 or later
- npm
- Git
- Visual Studio Code or any code editor
- Google Chrome, Microsoft Edge or Firefox

## 5. Installation and Setup

### Step 1: Clone the Repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
cd IT-Asset-Health-Monitoring
```

### Step 2: Backend Setup

Navigate to the backend folder:

```bash
cd backend
```

Create a Python virtual environment:

```bash
python -m venv .venv
```

Activate the virtual environment in Windows PowerShell:

```powershell
.\.venv\Scripts\Activate.ps1
```

Install the required dependencies:

```bash
pip install -r requirements.txt
```

### Step 3: Configure Environment Variables

- Copy the `.env.example` file and rename the copy to `.env`.
- Add your Groq API key and SECRET_KEY.
- Keep your `.env` file private and never upload it to GitHub.

### Step 4: Start the Backend

```bash
python app.py
```

The Flask backend runs at:

`http://localhost:5000`

### Step 5: Frontend Setup

Open another terminal and navigate to the frontend folder:

```bash
cd frontend
```

Install the frontend dependencies:

```bash
npm install
```

Start the frontend development server:

```bash
npm run dev
```

The frontend runs at:

`http://localhost:5173`

### Step 6: Access the Application

- Open the frontend URL in your browser.
- Register a user account or log in.
- Check the backend connection status.
- View live device health metrics and explore the dashboard.

**Note:** The backend must run on the computer whose hardware is being monitored. The Groq API assistant requires a valid API key; the monitoring dashboard can still function without it.

## 6. Project Goal

The goal of AssetPulse is to simplify IT asset monitoring by providing real-time hardware insights, automated health evaluation, alerts and AI-powered recommendations through a single user-friendly dashboard.

## 7. Future Enhancements

- Multi-device monitoring.
- CPU and GPU temperature monitoring.
- Email and SMS notifications.
- Warranty tracking.
- Role-based access control.
- PostgreSQL database integration.
- Predictive analysis for early issue detection.
- PDF and CSV report exports.
- Customizable alert thresholds.
- Cross-platform support for Linux and macOS.

