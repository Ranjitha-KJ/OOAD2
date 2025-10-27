# Survey & Election Management System

A full-stack web application for creating and managing surveys and elections with voice input support and file upload capabilities.

## Features

- **Survey Management**: Create, publish, and analyze surveys with multiple question types
- **Election System**: Conduct candidate elections with secure voting
- **Voice Input**: Use speech recognition to select options in surveys and elections
- **Text-to-Speech**: Accessibility features for reading questions and options
- **File Upload**: Support for file uploads and photo capture in surveys
- **Real-time Results**: View survey responses and election results with charts
- **User Authentication**: Secure login system with admin and user roles
- **Responsive Design**: Works on desktop and mobile devices

## Technology Stack

### Backend
- **Node.js** with Express.js
- **SQLite** database
- **JWT** authentication
- **Multer** for file uploads
- **bcryptjs** for password hashing

### Frontend
- **Vanilla JavaScript** (ES6+)
- **Web Speech API** for voice input/output
- **Canvas API** for photo capture
- **Local Storage** fallback for offline functionality

## Installation

1. **Install Dependencies**
   ```bash
   npm install
   ```

2. **Initialize Database**
   ```bash
   npm run init-db
   ```

3. **Start the Server**
   ```bash
   npm start
   ```
   
   For development with auto-restart:
   ```bash
   npm run dev
   ```

4. **Access the Application**
   - Backend API: `http://localhost:3000/api`
   - Frontend: Open `index.html` in your browser

## Default Accounts

After running `npm run init-db`, you'll have these default accounts:

### Admin Account
- **Username**: `admin`
- **Password**: `admin123`
- **Role**: Admin (can create surveys/elections, view results)

### Test User Account
- **Username**: `user`
- **Password**: `user123`
- **Role**: User (can take surveys, vote in elections)

⚠️ **Important**: Change these default passwords in production!

## API Endpoints

### Authentication
- `POST /api/auth/login` - User login
- `POST /api/auth/register` - User registration

### Surveys
- `GET /api/surveys` - Get all surveys
- `POST /api/surveys` - Create new survey (Admin only)
- `GET /api/surveys/:id` - Get survey by ID
- `POST /api/surveys/:id/responses` - Submit survey response
- `GET /api/surveys/:id/responses` - Get survey responses (Admin only)

### Elections
- `GET /api/elections` - Get all elections
- `POST /api/elections` - Create new election (Admin only)
- `POST /api/elections/:id/vote` - Submit vote
- `GET /api/elections/:id/results` - Get election results (Admin only)

### File Upload
- `POST /api/upload` - Upload files/photos

## Question Types

1. **Text Input** - Single line text
2. **Long Text** - Multi-line text area
3. **Single Choice** - Radio buttons
4. **Multiple Choice** - Checkboxes
5. **Rating Scale** - 1-5 star rating
6. **File Upload** - Document uploads
7. **Photo Capture** - Camera capture or file upload

## Voice Commands

### Survey Options
- Say numbers: "1", "2", "3", etc.
- Say ordinals: "first", "second", "third", etc.
- Say number words: "one", "two", "three", etc.

### Examples
- "Option 1" or "first" or "one" → Selects first option
- "Option 2 and 3" → Selects second and third options (for checkboxes)
- "Candidate 1" → Selects first candidate in elections

## File Structure

```
├── server.js              # Express server
├── app.js                 # Original localStorage version
├── app-api.js             # API-integrated frontend
├── index.html             # Main HTML file
├── styles.css             # CSS styles
├── package.json           # Dependencies
├── scripts/
│   └── init-db.js        # Database initialization
└── uploads/               # File upload directory
```

## Environment Variables

Create a `.env` file for production:

```env
PORT=3000
JWT_SECRET=your-super-secret-jwt-key
FRONTEND_URL=http://localhost:8080
```

## Security Features

- **JWT Authentication** with token expiration
- **Password Hashing** using bcrypt
- **Rate Limiting** to prevent abuse
- **CORS Protection** with configurable origins
- **Helmet** for security headers
- **File Upload Validation** with type checking
- **SQL Injection Protection** with parameterized queries

## Development

### Adding New Question Types

1. Add the type to the question type selector in `renderSurveysTab()`
2. Implement rendering logic in `renderQuestionForTake()`
3. Add results display logic in `renderQuestionResults()`
4. Update form submission in `handleSubmitSurvey()`

### Adding New API Endpoints

1. Add route handler in `server.js`
2. Add corresponding frontend function in `app-api.js`
3. Update the UI to use the new functionality

## Deployment

### Using PM2 (Recommended)
```bash
npm install -g pm2
pm2 start server.js --name "survey-app"
pm2 startup
pm2 save
```

### Using Docker
```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
EXPOSE 3000
CMD ["npm", "start"]
```

## Troubleshooting

### Common Issues

1. **Database locked**: Stop the server and restart
2. **File upload fails**: Check uploads directory permissions
3. **Voice not working**: Ensure HTTPS or localhost for Web Speech API
4. **CORS errors**: Update FRONTEND_URL in server configuration

### Logs
- Server logs: Check console output
- Database: SQLite file is created automatically
- File uploads: Check `uploads/` directory

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## License

MIT License - see LICENSE file for details.