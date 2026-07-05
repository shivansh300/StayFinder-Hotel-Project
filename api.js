import { API_BASE_URL } from "./config.js";

function buildHotelParams(filters) {
  const params = new URLSearchParams();

  if (filters.search) {
    params.set("search", filters.search.trim());
  }

  if (filters.location) {
    params.set("location", filters.location);
  }

  if (filters.minPrice) {
    params.set("min_price", filters.minPrice);
  }

  if (filters.maxPrice) {
    params.set("max_price", filters.maxPrice);
  }

  if (Number(filters.minRating) > 0) {
    params.set("min_rating", filters.minRating);
  }

  if (filters.orderBy) {
    params.set("order_by", filters.orderBy);
  }

  params.set("limit", String(filters.limit));
  params.set("skip", String(filters.skip));

  return params;
}

function assertOk(response) {
  if (!response.ok) {
    throw new Error(`API request failed with status ${response.status}`);
  }
}

export function normalizeHotel(hotel) {
  if (!hotel || typeof hotel !== "object") {
    return null;
  }

  const price = Number.parseFloat(hotel.price);
  const photos = Array.isArray(hotel.photos) ? hotel.photos.filter(Boolean) : [];

  return {
    id: Number(hotel.id),
    name: hotel.name || "Unnamed hotel",
    location: hotel.location || "Unknown city",
    price: Number.isFinite(price) ? price : 0,
    rating: Number(hotel.rating) || 0,
    thumbnail: hotel.thumbnail || photos[0] || "",
    description: hotel.description || "No description available.",
    photos,
  };
}

export async function fetchHotels(filters, options = {}) {
  const params = buildHotelParams(filters);
  const response = await fetch(`${API_BASE_URL}/hotels/?${params.toString()}`, {
    signal: options.signal,
  });

  assertOk(response);
  const payload = await response.json();
  const hotels = Array.isArray(payload.data)
    ? payload.data.map(normalizeHotel).filter(Boolean)
    : [];

  return {
    status: payload.status,
    count: Number(payload.count) || hotels.length,
    returned: Number(payload.returned) || hotels.length,
    message: payload.message || "",
    hotels,
  };
}

export async function fetchHotelById(id, options = {}) {
  const response = await fetch(`${API_BASE_URL}/hotels/${id}/`, {
    signal: options.signal,
  });

  assertOk(response);
  const payload = await response.json();
  const hotel = normalizeHotel(payload.data);

  if (!hotel) {
    throw new Error("Hotel details were not found.");
  }

  return hotel;
}
