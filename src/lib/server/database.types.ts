
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "companies": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"disabled_at": string | null,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"disabled_at"?: string | null,"id"?: string,"name": string
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"disabled_at"?: string | null,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"houses": {
                  Row: {
                    "address": string,"company_id": string,"created_at": string,"deal": NonNullable<Json>,"deleted_at": string | null,"id": string,"revision": number,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: never,"company_id"?: string,"created_at"?: string,"deal": NonNullable<Json>,"deleted_at"?: string | null,"id": string,"revision"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "address"?: never,"company_id"?: string,"created_at"?: string,"deal"?: NonNullable<Json>,"deleted_at"?: string | null,"id"?: string,"revision"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "houses_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "houses_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    }
                  ]
                },"people": {
                  Row: {
                    "company_id": string,"created_at": string,"disabled_at": string | null,"id": string,"must_choose_password": boolean,"name": string,"role": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"disabled_at"?: string | null,"id": string,"must_choose_password"?: boolean,"name": string,"role"?: string
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"disabled_at"?: string | null,"id"?: string,"must_choose_password"?: boolean,"name"?: string,"role"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "people_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "admin_add_company":
{ Args: { "company_name": string }; Returns: string
                           },
"admin_add_person":
{ Args: { "company": string,"person": string,"person_name": string,"person_role": string }; Returns: undefined
                           },
"admin_change_email":
{ Args: { "new_email": string,"person": string }; Returns: undefined
                           },
"admin_check_email":
{ Args: { "new_email": string }; Returns: undefined
                           },
"admin_delete_company":
{ Args: { "company": string,"typed_name": string }; Returns: undefined
                           },
"admin_disable_company":
{ Args: { "company": string,"disable": boolean }; Returns: undefined
                           },
"admin_disable_person":
{ Args: { "disable": boolean,"person": string }; Returns: undefined
                           },
"admin_exists":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"admin_overview":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_read_log":
{ Args: { "before"?: number }; Returns: {
              "at": string,"id": number,"what": string,"who": string
            }[]
                           },
"admin_remove_person":
{ Args: { "person": string }; Returns: undefined
                           },
"admin_rename_company":
{ Args: { "company": string,"new_name": string }; Returns: undefined
                           },
"admin_rename_person":
{ Args: { "new_name": string,"person": string }; Returns: undefined
                           },
"admin_reset_authenticator":
{ Args: { "person": string }; Returns: undefined
                           },
"admin_reset_password":
{ Args: { "person": string }; Returns: undefined
                           },
"admin_restore_company":
{ Args: { "company": string }; Returns: undefined
                           },
"admin_set_plan":
{ Args: { "new_plan": string }; Returns: undefined
                           },
"admin_set_role":
{ Args: { "new_role": string,"person": string }; Returns: undefined
                           },
"admin_sign_out":
{ Args: { "person": string }; Returns: undefined
                           },
"admin_step_failed":
{ Args: { "person": string,"step": string }; Returns: undefined
                           },
"cleanup_company":
{ Args: { "company": string }; Returns: undefined
                           },
"cleanup_list_companies":
{ Args: Record<PropertyKey, never>; Returns: {
              "id": string,"name": string
            }[]
                           },
"cleanup_list_files":
{ Args: { "company": string }; Returns: {
              "path": string
            }[]
                           },
"cleanup_rest":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"finish_sign_in":
{ Args: { "email_key": string }; Returns: undefined
                           },
"make_first_admin":
{ Args: { "company_name": string,"person": string,"person_name": string }; Returns: undefined
                           },
"my_session":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"password_was_chosen":
{ Args: { "person": string }; Returns: undefined
                           },
"save_house":
{ Args: { "changes": Json,"house": string,"is_new": boolean }; Returns: {
              "address": string,
"company_id": string,
"created_at": string,
"deal": NonNullable<Json>,
"deleted_at": string | null,
"id": string,
"revision": number,
"updated_at": string,
"updated_by": string | null
            }[]
                          SetofOptions: {
        from: "*"
        to: "houses"
        isOneToOne: false
        isSetofReturn: true
      } },
"setup_report":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"start_sign_in":
{ Args: { "email_key": string,"place_key": string }; Returns: boolean
                           }
          }
          Enums: {
            [_ in never]: never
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
  "public": {
          Enums: {
            
          }
        }
} as const
