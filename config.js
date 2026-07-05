export const API_BASE_URL = "https://demohotelsapi.pythonanywhere.com";

export const LOCATIONS = [
  "Ahmedabad",
  "Bengaluru",
  "Chennai",
  "Delhi",
  "Goa",
  "Gurgaon",
  "Hyderabad",
  "Jaipur",
  "Kolkata",
  "Mumbai",
  "Noida",
  "Pune",
];

export const DEFAULT_FILTERS = {
  search: "",
  location: "",
  minPrice: "",
  maxPrice: "",
  minRating: "0",
  orderBy: "-rating",
  limit: 12,
  skip: 0,
};
