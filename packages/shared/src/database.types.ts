
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "access_tokens": {
                  Row: {
                    "access_version": number,"created_at": string,"expires_at": string,"id": string,"order_id": string,"token_hash": string,"used_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "access_version"?: number,"created_at"?: string,"expires_at": string,"id"?: string,"order_id": string,"token_hash": string,"used_at"?: string | null
                  }
                  Update: {
                    "access_version"?: number,"created_at"?: string,"expires_at"?: string,"id"?: string,"order_id"?: string,"token_hash"?: string,"used_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "access_tokens_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"advisor_config": {
                  Row: {
                    "id": boolean,"radius_km": number,"w_availability": number,"w_distance": number,"w_security": number
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: boolean,"radius_km": number,"w_availability": number,"w_distance": number,"w_security": number
                  }
                  Update: {
                    "id"?: boolean,"radius_km"?: number,"w_availability"?: number,"w_distance"?: number,"w_security"?: number
                  }
                  Relationships: [
                    
                  ]
                },"anomalies": {
                  Row: {
                    "compartment_id": string | null,"created_at": string,"id": string,"note": string | null,"resolved_at": string | null,"resolved_by": string | null,"severity": Database["public"]['Enums']["severity"],"station_id": string,"type": Database["public"]['Enums']["anomaly_type"]
                  }
                  ComputedFields: never
                  Insert: {
                    "compartment_id"?: string | null,"created_at"?: string,"id"?: string,"note"?: string | null,"resolved_at"?: string | null,"resolved_by"?: string | null,"severity"?: Database["public"]['Enums']["severity"],"station_id": string,"type": Database["public"]['Enums']["anomaly_type"]
                  }
                  Update: {
                    "compartment_id"?: string | null,"created_at"?: string,"id"?: string,"note"?: string | null,"resolved_at"?: string | null,"resolved_by"?: string | null,"severity"?: Database["public"]['Enums']["severity"],"station_id"?: string,"type"?: Database["public"]['Enums']["anomaly_type"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "anomalies_compartment_id_fkey"
      columns: ["compartment_id"]
isOneToOne: false
      referencedRelation: "compartments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "anomalies_resolved_by_fkey"
      columns: ["resolved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "anomalies_station_id_fkey"
      columns: ["station_id"]
isOneToOne: false
      referencedRelation: "stations"
      referencedColumns: ["id"]
    }
                  ]
                },"app_config": {
                  Row: {
                    "free_storage_hours": number,"id": boolean,"overdue_block_hours": number,"overdue_fee": number,"overdue_min_grace_minutes": number,"reservation_hold_min": number,"service_fee": number
                  }
                  ComputedFields: never
                  Insert: {
                    "free_storage_hours": number,"id"?: boolean,"overdue_block_hours": number,"overdue_fee": number,"overdue_min_grace_minutes"?: number,"reservation_hold_min": number,"service_fee": number
                  }
                  Update: {
                    "free_storage_hours"?: number,"id"?: boolean,"overdue_block_hours"?: number,"overdue_fee"?: number,"overdue_min_grace_minutes"?: number,"reservation_hold_min"?: number,"service_fee"?: number
                  }
                  Relationships: [
                    
                  ]
                },"audit_logs": {
                  Row: {
                    "action": string,"actor_id": string | null,"created_at": string,"id": number,"reason": string | null,"target": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"created_at"?: string,"id"?: never,"reason"?: string | null,"target"?: string | null
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"created_at"?: string,"id"?: never,"reason"?: string | null,"target"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_logs_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"compartment_events": {
                  Row: {
                    "compartment_id": string,"created_at": string,"id": number,"payload": NonNullable<Json>,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "compartment_id": string,"created_at"?: string,"id"?: never,"payload"?: NonNullable<Json>,"type": string
                  }
                  Update: {
                    "compartment_id"?: string,"created_at"?: string,"id"?: never,"payload"?: NonNullable<Json>,"type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "compartment_events_compartment_id_fkey"
      columns: ["compartment_id"]
isOneToOne: false
      referencedRelation: "compartments"
      referencedColumns: ["id"]
    }
                  ]
                },"compartments": {
                  Row: {
                    "door_state": Database["public"]['Enums']["door_state"],"has_parcel": boolean,"id": string,"number": number,"size": Database["public"]['Enums']["compartment_size"],"station_id": string,"status": Database["public"]['Enums']["compartment_status"],"temperature_c": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "door_state"?: Database["public"]['Enums']["door_state"],"has_parcel"?: boolean,"id"?: string,"number": number,"size": Database["public"]['Enums']["compartment_size"],"station_id": string,"status"?: Database["public"]['Enums']["compartment_status"],"temperature_c"?: number | null
                  }
                  Update: {
                    "door_state"?: Database["public"]['Enums']["door_state"],"has_parcel"?: boolean,"id"?: string,"number"?: number,"size"?: Database["public"]['Enums']["compartment_size"],"station_id"?: string,"status"?: Database["public"]['Enums']["compartment_status"],"temperature_c"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "compartments_station_id_fkey"
      columns: ["station_id"]
isOneToOne: false
      referencedRelation: "stations"
      referencedColumns: ["id"]
    }
                  ]
                },"courier_locations": {
                  Row: {
                    "accuracy_m": number | null,"courier_id": string,"lat": number,"lng": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accuracy_m"?: number | null,"courier_id": string,"lat": number,"lng": number,"updated_at"?: string
                  }
                  Update: {
                    "accuracy_m"?: number | null,"courier_id"?: string,"lat"?: number,"lng"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "courier_locations_courier_id_fkey"
      columns: ["courier_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "body": string | null,"created_at": string,"data": NonNullable<Json>,"id": string,"read_at": string | null,"title": string,"type": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"created_at"?: string,"data"?: NonNullable<Json>,"id"?: string,"read_at"?: string | null,"title": string,"type": string,"user_id": string
                  }
                  Update: {
                    "body"?: string | null,"created_at"?: string,"data"?: NonNullable<Json>,"id"?: string,"read_at"?: string | null,"title"?: string,"type"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"order_events": {
                  Row: {
                    "created_at": string,"description": string | null,"id": number,"lat": number | null,"lng": number | null,"location": string | null,"order_id": string,"status": Database["public"]['Enums']["order_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"id"?: never,"lat"?: number | null,"lng"?: number | null,"location"?: string | null,"order_id": string,"status": Database["public"]['Enums']["order_status"]
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"id"?: never,"lat"?: number | null,"lng"?: number | null,"location"?: string | null,"order_id"?: string,"status"?: Database["public"]['Enums']["order_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_events_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"orders": {
                  Row: {
                    "access_version": number,"base_price": number,"code": string,"compartment_id": string | null,"courier_id": string | null,"created_at": string,"customer_id": string,"discount": number,"id": string,"items": NonNullable<Json>,"overdue_paid_until": string | null,"package_ref": string | null,"paid_at": string | null,"picked_up_at": string | null,"pickup_window": unknown,"promo_code": string | null,"ready_at": string | null,"reserved_until": string | null,"service_fee": number,"shop_name": string | null,"size": Database["public"]['Enums']["compartment_size"],"source": string,"station_id": string,"status": Database["public"]['Enums']["order_status"],"total": number,"access_window_end": string | null,"can_see_order": boolean | null,"overdue_due": Json | null
                  }
                  ComputedFields: "access_window_end" | "can_see_order" | "overdue_due"
                  Insert: {
                    "access_version"?: number,"base_price"?: number,"code": string,"compartment_id"?: string | null,"courier_id"?: string | null,"created_at"?: string,"customer_id": string,"discount"?: number,"id"?: string,"items"?: NonNullable<Json>,"overdue_paid_until"?: string | null,"package_ref"?: string | null,"paid_at"?: string | null,"picked_up_at"?: string | null,"pickup_window"?: unknown,"promo_code"?: string | null,"ready_at"?: string | null,"reserved_until"?: string | null,"service_fee"?: number,"shop_name"?: string | null,"size": Database["public"]['Enums']["compartment_size"],"source"?: string,"station_id": string,"status"?: Database["public"]['Enums']["order_status"],"total"?: number
                  }
                  Update: {
                    "access_version"?: number,"base_price"?: number,"code"?: string,"compartment_id"?: string | null,"courier_id"?: string | null,"created_at"?: string,"customer_id"?: string,"discount"?: number,"id"?: string,"items"?: NonNullable<Json>,"overdue_paid_until"?: string | null,"package_ref"?: string | null,"paid_at"?: string | null,"picked_up_at"?: string | null,"pickup_window"?: unknown,"promo_code"?: string | null,"ready_at"?: string | null,"reserved_until"?: string | null,"service_fee"?: number,"shop_name"?: string | null,"size"?: Database["public"]['Enums']["compartment_size"],"source"?: string,"station_id"?: string,"status"?: Database["public"]['Enums']["order_status"],"total"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "orders_compartment_id_fkey"
      columns: ["compartment_id"]
isOneToOne: false
      referencedRelation: "compartments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_courier_id_fkey"
      columns: ["courier_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_station_id_fkey"
      columns: ["station_id"]
isOneToOne: false
      referencedRelation: "stations"
      referencedColumns: ["id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "amount": number,"created_at": string,"id": string,"kind": string,"method": Database["public"]['Enums']["payment_method"],"order_id": string,"status": Database["public"]['Enums']["payment_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"id"?: string,"kind"?: string,"method": Database["public"]['Enums']["payment_method"],"order_id": string,"status": Database["public"]['Enums']["payment_status"]
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"id"?: string,"kind"?: string,"method"?: Database["public"]['Enums']["payment_method"],"order_id"?: string,"status"?: Database["public"]['Enums']["payment_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"pin_tickets": {
                  Row: {
                    "expires_at": string,"id": string,"ticket_hash": string,"used_at": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "expires_at": string,"id"?: string,"ticket_hash": string,"used_at"?: string | null,"user_id": string
                  }
                  Update: {
                    "expires_at"?: string,"id"?: string,"ticket_hash"?: string,"used_at"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "pin_tickets_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"pricing_config": {
                  Row: {
                    "base_price": number,"size": Database["public"]['Enums']["compartment_size"]
                  }
                  ComputedFields: never
                  Insert: {
                    "base_price": number,"size": Database["public"]['Enums']["compartment_size"]
                  }
                  Update: {
                    "base_price"?: number,"size"?: Database["public"]['Enums']["compartment_size"]
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "address": string | null,"avatar_url": string | null,"created_at": string,"full_name": string | null,"id": string,"language": string,"phone": string | null,"pin_failed_attempts": number,"pin_hash": string | null,"pin_locked_until": string | null,"role": Database["public"]['Enums']["user_role"],"station_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"avatar_url"?: string | null,"created_at"?: string,"full_name"?: string | null,"id": string,"language"?: string,"phone"?: string | null,"pin_failed_attempts"?: number,"pin_hash"?: string | null,"pin_locked_until"?: string | null,"role"?: Database["public"]['Enums']["user_role"],"station_id"?: string | null
                  }
                  Update: {
                    "address"?: string | null,"avatar_url"?: string | null,"created_at"?: string,"full_name"?: string | null,"id"?: string,"language"?: string,"phone"?: string | null,"pin_failed_attempts"?: number,"pin_hash"?: string | null,"pin_locked_until"?: string | null,"role"?: Database["public"]['Enums']["user_role"],"station_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_station_id_fkey"
      columns: ["station_id"]
isOneToOne: false
      referencedRelation: "stations"
      referencedColumns: ["id"]
    }
                  ]
                },"promos": {
                  Row: {
                    "code": string,"kind": string,"quota": number | null,"valid_until": string | null,"value": number
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"kind": string,"quota"?: number | null,"valid_until"?: string | null,"value": number
                  }
                  Update: {
                    "code"?: string,"kind"?: string,"quota"?: number | null,"valid_until"?: string | null,"value"?: number
                  }
                  Relationships: [
                    
                  ]
                },"push_tokens": {
                  Row: {
                    "token": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "token": string,"user_id": string
                  }
                  Update: {
                    "token"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "push_tokens_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"station_tickets": {
                  Row: {
                    "created_at": string,"expires_at": string,"id": string,"station_id": string,"ticket_hash": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"expires_at": string,"id"?: string,"station_id": string,"ticket_hash": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"expires_at"?: string,"id"?: string,"station_id"?: string,"ticket_hash"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "station_tickets_station_id_fkey"
      columns: ["station_id"]
isOneToOne: false
      referencedRelation: "stations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "station_tickets_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"stations": {
                  Row: {
                    "address": string | null,"battery_pct": number | null,"created_at": string,"current_nonce": string | null,"current_short_code": string | null,"id": string,"is_online": boolean,"last_heartbeat_at": string | null,"lat": number,"lng": number,"name": string,"nonce_expires_at": string | null,"prev_nonce": string | null,"prev_nonce_expires_at": string | null,"prev_short_code": string | null,"solar_watt": number | null,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"battery_pct"?: number | null,"created_at"?: string,"current_nonce"?: string | null,"current_short_code"?: string | null,"id"?: string,"is_online"?: boolean,"last_heartbeat_at"?: string | null,"lat": number,"lng": number,"name": string,"nonce_expires_at"?: string | null,"prev_nonce"?: string | null,"prev_nonce_expires_at"?: string | null,"prev_short_code"?: string | null,"solar_watt"?: number | null,"type": string
                  }
                  Update: {
                    "address"?: string | null,"battery_pct"?: number | null,"created_at"?: string,"current_nonce"?: string | null,"current_short_code"?: string | null,"id"?: string,"is_online"?: boolean,"last_heartbeat_at"?: string | null,"lat"?: number,"lng"?: number,"name"?: string,"nonce_expires_at"?: string | null,"prev_nonce"?: string | null,"prev_nonce_expires_at"?: string | null,"prev_short_code"?: string | null,"solar_watt"?: number | null,"type"?: string
                  }
                  Relationships: [
                    
                  ]
                },"unlock_commands": {
                  Row: {
                    "actor_id": string,"compartment_id": string,"created_at": string,"executed_at": string | null,"id": string,"order_id": string | null,"purpose": string,"reason": string | null,"station_id": string,"status": Database["public"]['Enums']["unlock_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id": string,"compartment_id": string,"created_at"?: string,"executed_at"?: string | null,"id"?: string,"order_id"?: string | null,"purpose": string,"reason"?: string | null,"station_id": string,"status"?: Database["public"]['Enums']["unlock_status"]
                  }
                  Update: {
                    "actor_id"?: string,"compartment_id"?: string,"created_at"?: string,"executed_at"?: string | null,"id"?: string,"order_id"?: string | null,"purpose"?: string,"reason"?: string | null,"station_id"?: string,"status"?: Database["public"]['Enums']["unlock_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "unlock_commands_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "unlock_commands_compartment_id_fkey"
      columns: ["compartment_id"]
isOneToOne: false
      referencedRelation: "compartments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "unlock_commands_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "unlock_commands_station_id_fkey"
      columns: ["station_id"]
isOneToOne: false
      referencedRelation: "stations"
      referencedColumns: ["id"]
    }
                  ]
                },"wallet_transactions": {
                  Row: {
                    "amount": number,"created_at": string,"id": number,"kind": string,"order_id": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"id"?: never,"kind": string,"order_id"?: string | null,"user_id": string
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"id"?: never,"kind"?: string,"order_id"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "wallet_transactions_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "wallet_transactions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"wallets": {
                  Row: {
                    "balance": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "balance"?: number,"user_id": string
                  }
                  Update: {
                    "balance"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "wallets_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "_anomaly_label_en":
{ Args: { "p_type": Database["public"]['Enums']["anomaly_type"] }; Returns: string
                           },
"_consume_pin_ticket":
{ Args: { "p_ticket": string }; Returns: undefined
                           },
"_create_auth_user":
{ Args: { "p_email": string,"p_full_name": string,"p_password": string,"p_phone": string }; Returns: string
                           },
"_notify":
{ Args: { "p_body": string,"p_data"?: Json,"p_title": string,"p_type": string,"p_user": string }; Returns: undefined
                           },
"_require_device":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"_require_role":
{ Args: { "p_roles": (Database["public"]['Enums']["user_role"])[] }; Returns: string
                           },
"access_window_end":
{ Args: { "o": Omit<Database["public"]['Tables']["orders"]['Row'], Database["public"]['Tables']["orders"]['ComputedFields']> }; Returns: string
                           },
"admin_accounts":
{ Args: { "p_role": Database["public"]['Enums']["user_role"] }; Returns: {
              "active": boolean,"active_tasks": number,"delivered": number,"email": string,"full_name": string,"id": string,"phone": string,"role": Database["public"]['Enums']["user_role"],"station_id": string,"station_name": string
            }[]
                           },
"admin_add_compartments":
{ Args: { "p_count": number,"p_size": Database["public"]['Enums']["compartment_size"],"p_station": string }; Returns: number
                           },
"admin_anomalies":
{ Args: { "p_open_only"?: boolean,"p_station"?: string }; Returns: {
              "compartment_number": number,"created_at": string,"id": string,"note": string,"resolved_at": string,"resolved_by_name": string,"severity": Database["public"]['Enums']["severity"],"station_id": string,"station_name": string,"type": Database["public"]['Enums']["anomaly_type"]
            }[]
                           },
"admin_create_account":
{ Args: { "p_email": string,"p_full_name": string,"p_password": string,"p_phone": string,"p_role": Database["public"]['Enums']["user_role"],"p_station"?: string }; Returns: string
                           },
"admin_daily_stats":
{ Args: { "p_days"?: number }; Returns: {
              "day": string,"dropoffs": number,"orders": number,"pickups": number
            }[]
                           },
"admin_network_summary":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_resolve_anomaly":
{ Args: { "p_anomaly": string,"p_note"?: string }; Returns: undefined
                           },
"admin_set_account_active":
{ Args: { "p_active": boolean,"p_user": string }; Returns: undefined
                           },
"admin_set_maintenance":
{ Args: { "p_compartment": string,"p_on": boolean,"p_reason": string }; Returns: Database["public"]['Enums']["compartment_status"]
                           },
"admin_station_compartments":
{ Args: { "p_station": string }; Returns: {
              "customer_name": string,"door_state": Database["public"]['Enums']["door_state"],"has_parcel": boolean,"id": string,"number": number,"order_code": string,"order_id": string,"order_status": Database["public"]['Enums']["order_status"],"ready_at": string,"size": Database["public"]['Enums']["compartment_size"],"status": Database["public"]['Enums']["compartment_status"],"temperature_c": number
            }[]
                           },
"admin_stations":
{ Args: Record<PropertyKey, never>; Returns: {
              "address": string,"available": number,"avg_temp_c": number,"battery_pct": number,"compartments_total": number,"id": string,"is_online": boolean,"last_heartbeat_at": string,"lat": number,"lng": number,"maintenance": number,"name": string,"occupied": number,"open_anomalies": number,"solar_watt": number,"type": string
            }[]
                           },
"admin_unlock":
{ Args: { "p_compartment": string,"p_reason": string }; Returns: string
                           },
"admin_upsert_station":
{ Args: { "p_address": string,"p_id": string,"p_lat": number,"p_lng": number,"p_name": string,"p_type": string }; Returns: string
                           },
"auth_role":
{ Args: Record<PropertyKey, never>; Returns: Database["public"]['Enums']["user_role"]
                           },
"can_see_order":
{ Args: { "o": Omit<Database["public"]['Tables']["orders"]['Row'], Database["public"]['Tables']["orders"]['ComputedFields']> }; Returns: boolean
                           },
"cancel_order":
{ Args: { "p_order": string }; Returns: {
              "access_version": number,
"base_price": number,
"code": string,
"compartment_id": string | null,
"courier_id": string | null,
"created_at": string,
"customer_id": string,
"discount": number,
"id": string,
"items": NonNullable<Json>,
"overdue_paid_until": string | null,
"package_ref": string | null,
"paid_at": string | null,
"picked_up_at": string | null,
"pickup_window": unknown,
"promo_code": string | null,
"ready_at": string | null,
"reserved_until": string | null,
"service_fee": number,
"shop_name": string | null,
"size": Database["public"]['Enums']["compartment_size"],
"source": string,
"station_id": string,
"status": Database["public"]['Enums']["order_status"],
"total": number
            }
                          SetofOptions: {
        from: "*"
        to: "orders"
        isOneToOne: true
        isSetofReturn: false
      } },
"courier_pickup":
{ Args: { "p_order": string }; Returns: {
              "access_version": number,
"base_price": number,
"code": string,
"compartment_id": string | null,
"courier_id": string | null,
"created_at": string,
"customer_id": string,
"discount": number,
"id": string,
"items": NonNullable<Json>,
"overdue_paid_until": string | null,
"package_ref": string | null,
"paid_at": string | null,
"picked_up_at": string | null,
"pickup_window": unknown,
"promo_code": string | null,
"ready_at": string | null,
"reserved_until": string | null,
"service_fee": number,
"shop_name": string | null,
"size": Database["public"]['Enums']["compartment_size"],
"source": string,
"station_id": string,
"status": Database["public"]['Enums']["order_status"],
"total": number
            }
                          SetofOptions: {
        from: "*"
        to: "orders"
        isOneToOne: true
        isSetofReturn: false
      } },
"courier_report_problem":
{ Args: { "p_kind": string,"p_note"?: string,"p_order": string }; Returns: Json
                           },
"courier_update_location":
{ Args: { "p_accuracy"?: number,"p_lat": number,"p_lng": number }; Returns: undefined
                           },
"create_order":
{ Args: { "p_items"?: Json,"p_package_ref": string,"p_pickup_window"?: unknown,"p_promo"?: string,"p_shop_name"?: string,"p_size": Database["public"]['Enums']["compartment_size"],"p_source"?: string,"p_station": string }; Returns: {
              "access_version": number,
"base_price": number,
"code": string,
"compartment_id": string | null,
"courier_id": string | null,
"created_at": string,
"customer_id": string,
"discount": number,
"id": string,
"items": NonNullable<Json>,
"overdue_paid_until": string | null,
"package_ref": string | null,
"paid_at": string | null,
"picked_up_at": string | null,
"pickup_window": unknown,
"promo_code": string | null,
"ready_at": string | null,
"reserved_until": string | null,
"service_fee": number,
"shop_name": string | null,
"size": Database["public"]['Enums']["compartment_size"],
"source": string,
"station_id": string,
"status": Database["public"]['Enums']["order_status"],
"total": number
            }
                          SetofOptions: {
        from: "*"
        to: "orders"
        isOneToOne: true
        isSetofReturn: false
      } },
"current_station":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"device_heartbeat":
{ Args: { "p_battery": number,"p_solar_watt": number }; Returns: undefined
                           },
"device_redeem_token":
{ Args: { "p_token": string }; Returns: Json
                           },
"device_report":
{ Args: { "p_compartment": string,"p_payload"?: Json,"p_type": string }; Returns: undefined
                           },
"device_rotate_nonce":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"ecommerce_advance":
{ Args: { "p_order": string }; Returns: {
              "created_at": string,
"description": string | null,
"id": number,
"lat": number | null,
"lng": number | null,
"location": string | null,
"order_id": string,
"status": Database["public"]['Enums']["order_status"]
            }
                          SetofOptions: {
        from: "*"
        to: "order_events"
        isOneToOne: true
        isSetofReturn: false
      } },
"ecommerce_checkout":
{ Args: { "p_items": Json,"p_package_ref": string,"p_shop_name": string,"p_size": Database["public"]['Enums']["compartment_size"],"p_station": string }; Returns: {
              "access_version": number,
"base_price": number,
"code": string,
"compartment_id": string | null,
"courier_id": string | null,
"created_at": string,
"customer_id": string,
"discount": number,
"id": string,
"items": NonNullable<Json>,
"overdue_paid_until": string | null,
"package_ref": string | null,
"paid_at": string | null,
"picked_up_at": string | null,
"pickup_window": unknown,
"promo_code": string | null,
"ready_at": string | null,
"reserved_until": string | null,
"service_fee": number,
"shop_name": string | null,
"size": Database["public"]['Enums']["compartment_size"],
"source": string,
"station_id": string,
"status": Database["public"]['Enums']["order_status"],
"total": number
            }
                          SetofOptions: {
        from: "*"
        to: "orders"
        isOneToOne: true
        isSetofReturn: false
      } },
"expire_reservations":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"issue_access_token":
{ Args: { "p_order": string }; Returns: Json
                           },
"mark_offline_stations":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"mark_overdue_orders":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"order_access_state":
{ Args: { "p_order": string }; Returns: Json
                           },
"order_tracking":
{ Args: { "p_order": string }; Returns: Json
                           },
"overdue_due":
{ Args: { "o": Omit<Database["public"]['Tables']["orders"]['Row'], Database["public"]['Tables']["orders"]['ComputedFields']> }; Returns: Json
                           },
"pay_order":
{ Args: { "p_method": Database["public"]['Enums']["payment_method"],"p_order": string,"p_pin_ticket"?: string }; Returns: {
              "access_version": number,
"base_price": number,
"code": string,
"compartment_id": string | null,
"courier_id": string | null,
"created_at": string,
"customer_id": string,
"discount": number,
"id": string,
"items": NonNullable<Json>,
"overdue_paid_until": string | null,
"package_ref": string | null,
"paid_at": string | null,
"picked_up_at": string | null,
"pickup_window": unknown,
"promo_code": string | null,
"ready_at": string | null,
"reserved_until": string | null,
"service_fee": number,
"shop_name": string | null,
"size": Database["public"]['Enums']["compartment_size"],
"source": string,
"station_id": string,
"status": Database["public"]['Enums']["order_status"],
"total": number
            }
                          SetofOptions: {
        from: "*"
        to: "orders"
        isOneToOne: true
        isSetofReturn: false
      } },
"pay_overdue":
{ Args: { "p_method": Database["public"]['Enums']["payment_method"],"p_order": string,"p_pin_ticket"?: string }; Returns: Json
                           },
"quote_price":
{ Args: { "p_promo"?: string,"p_size": Database["public"]['Enums']["compartment_size"] }; Returns: Json
                           },
"request_unlock":
{ Args: { "p_code": string,"p_order"?: string,"p_station": string,"p_ticket"?: string }; Returns: Json
                           },
"set_pin":
{ Args: { "p_pin": string,"p_pin_ticket"?: string }; Returns: undefined
                           },
"station_availability":
{ Args: { "p_size": Database["public"]['Enums']["compartment_size"] }; Returns: {
              "anomalies_30d": number,"available_of_size": number,"available_total": number,"is_online": boolean,"lat": number,"lng": number,"name": string,"predicted_occupancy": number,"station_id": string,"total_of_size": number,"type": string
            }[]
                           },
"topup_wallet":
{ Args: { "p_amount": number }; Returns: number
                           },
"verify_pin":
{ Args: { "p_pin": string }; Returns: Json
                           }
          }
          Enums: {
            "anomaly_type": "forced_open"|"sensor_error"|"offline"|"low_battery"|"door_left_open"|"overheat"|"compartment_broken"|"parcel_too_big","compartment_size": "S"|"M"|"L","compartment_status": "available"|"reserved"|"occupied"|"maintenance","door_state": "locked"|"open","order_status": "pending_payment"|"awaiting_dropoff"|"in_transit"|"ready_for_pickup"|"picked_up"|"completed"|"expired"|"cancelled"|"overdue","payment_method": "lokta_credit"|"dana"|"gopay"|"shopeepay","payment_status": "pending"|"success"|"failed","severity": "low"|"medium"|"high","unlock_status": "pending"|"executed"|"failed","user_role": "customer"|"courier"|"admin"|"device"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "anomaly_type": ["forced_open", "sensor_error", "offline", "low_battery", "door_left_open", "overheat", "compartment_broken", "parcel_too_big"],"compartment_size": ["S", "M", "L"],"compartment_status": ["available", "reserved", "occupied", "maintenance"],"door_state": ["locked", "open"],"order_status": ["pending_payment", "awaiting_dropoff", "in_transit", "ready_for_pickup", "picked_up", "completed", "expired", "cancelled", "overdue"],"payment_method": ["lokta_credit", "dana", "gopay", "shopeepay"],"payment_status": ["pending", "success", "failed"],"severity": ["low", "medium", "high"],"unlock_status": ["pending", "executed", "failed"],"user_role": ["customer", "courier", "admin", "device"]
          }
        }
} as const
