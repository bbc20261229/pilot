export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type BusinessType = "livestock" | "freelancer";
export type TaxType = "taxable" | "exempt" | "withholding";
export type TransactionType = "sale" | "purchase";
export type LivestockChangeType = "stocking" | "breeding" | "shipment" | "mortality";

type Table<Row, Insert, Update = Partial<Insert>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export interface Database {
  public: {
    Tables: {
      profiles: Table<
        {
          user_id: string;
          business_name: string;
          business_type: BusinessType;
          tax_type: TaxType;
          created_at: string;
          updated_at: string;
        },
        {
          user_id: string;
          business_name: string;
          business_type: BusinessType;
          tax_type: TaxType;
          created_at?: string;
          updated_at?: string;
        }
      >;
      partners: Table<
        {
          id: string;
          user_id: string;
          name: string;
          business_number: string | null;
          contact: string | null;
          partner_type: "customer" | "supplier" | "both";
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id: string;
          name: string;
          business_number?: string | null;
          contact?: string | null;
          partner_type: "customer" | "supplier" | "both";
          created_at?: string;
          updated_at?: string;
        }
      >;
      transactions: Table<
        {
          id: string;
          user_id: string;
          transaction_date: string;
          transaction_type: TransactionType;
          tax_type: TaxType;
          amount: number;
          vat_amount: number;
          item_name: string;
          partner_id: string | null;
          receipt_image_url: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id: string;
          transaction_date: string;
          transaction_type: TransactionType;
          tax_type: TaxType;
          amount: number;
          vat_amount?: number;
          item_name: string;
          partner_id?: string | null;
          receipt_image_url?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      livestock_inventory: Table<
        {
          id: string;
          user_id: string;
          change_date: string;
          species: string;
          change_type: LivestockChangeType;
          head_count: number;
          unit_price: number | null;
          notes: string | null;
          created_at: string;
        },
        {
          id?: string;
          user_id: string;
          change_date: string;
          species: string;
          change_type: LivestockChangeType;
          head_count: number;
          unit_price?: number | null;
          notes?: string | null;
          created_at?: string;
        }
      >;
      supply_inventory: Table<
        {
          id: string;
          user_id: string;
          movement_date: string;
          item_name: string;
          unit: string;
          current_quantity: number;
          quantity_change: number;
          reason: string;
          created_at: string;
        },
        {
          id?: string;
          user_id: string;
          movement_date: string;
          item_name: string;
          unit: string;
          current_quantity: number;
          quantity_change: number;
          reason: string;
          created_at?: string;
        }
      >;
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: {
      business_type: BusinessType;
      tax_type: TaxType;
      transaction_type: TransactionType;
      partner_type: "customer" | "supplier" | "both";
      livestock_change_type: LivestockChangeType;
    };
    CompositeTypes: Record<string, never>;
  };
}
