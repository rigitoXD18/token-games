
const API = import.meta.env.PROD
  ? (
      import.meta.env.VITE_API_URL ||
      "https://token-backend.onrender.com"
    )
  : "http://localhost:3001";

export default API;
