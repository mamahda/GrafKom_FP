export interface Property {
    id: number;
    title: string;
    description: string;
    price: number | null; // null = belum ada data dari mitra
    status: number;
    province: string | null; // null = belum ada data dari mitra
    regency: string | null; // null = belum ada data dari mitra
    district: string | null; // null = belum ada data dari mitra
    address: string | null; // null = belum ada data dari mitra
    building_area: number;
    land_area: number;
    electricity: number;
    water_source: number;
    bedrooms: number | null; // null = belum ada data dari mitra
    bathrooms: number | null; // null = belum ada data dari mitra
    floors: number | null; // null = belum ada data dari mitra
    garage: number | null; // null = belum ada data dari mitra
    carport: number | null; // null = belum ada data dari mitra
    certificate: string;
    year_constructed: number | null; // null = belum ada data dari mitra
    sale_type: string | null; // null = belum ada data dari mitra
    created_at: string;
    cover_image_url: string;
    property_type_id: number;
    user_id: number;
    latitude: number | null; // null = belum ada data dari mitra
    longitude: number | null; // null = belum ada data dari mitra
    images?: string[]; // gallery URLs; cover_image_url is used when empty
    model_url?: string; // URL of the interactive 3D viewer, if any
}

export interface GetAllPropertyResponse {
    success: boolean;
    message: string;
    data: Property[];
    meta?: {
        current_page: number;
        limit: number;
        total?: number;
    };
}

export interface GetPropertyByIdResponse {
    success: boolean;
    message: string;
    data: {
        property: Property;
    };
}
