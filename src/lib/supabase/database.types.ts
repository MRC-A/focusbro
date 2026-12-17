// Types de la base, au format de `supabase gen types typescript`.
// À régénérer après chaque migration : npm run db:types

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

type WorkoutCategory = "muscu" | "cardio";
type CardioType = "course" | "padel" | "foot" | "velo" | "natation" | "marche" | "randonnee" | "autre";
type WorkoutSource = "manuel" | "claude" | "strava";

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          display_name: string;
          username: string | null;
          height_cm: number | null;
          weight_kg: number | null;
          weekly_goal: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          display_name?: string;
          username?: string | null;
          height_cm?: number | null;
          weight_kg?: number | null;
          weekly_goal?: number;
        };
        Update: {
          display_name?: string;
          username?: string | null;
          height_cm?: number | null;
          weight_kg?: number | null;
          weekly_goal?: number;
        };
        Relationships: [];
      };
      workouts: {
        Row: {
          id: string;
          user_id: string;
          category: WorkoutCategory;
          cardio_type: CardioType | null;
          title: string;
          performed_at: string;
          duration_min: number | null;
          distance_km: number | null;
          elevation_m: number | null;
          avg_hr: number | null;
          rpe: number | null;
          notes: string;
          source: WorkoutSource;
          external_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["workouts"]["Row"]> & { category: WorkoutCategory };
        Update: Partial<Database["public"]["Tables"]["workouts"]["Row"]>;
        Relationships: [];
      };
      workout_exercises: {
        Row: {
          id: string;
          workout_id: string;
          user_id: string;
          position: number;
          name: string;
          notes: string;
        };
        Insert: { workout_id: string; position: number; name: string; notes?: string; user_id?: string };
        Update: Partial<Database["public"]["Tables"]["workout_exercises"]["Row"]>;
        Relationships: [
          {
            foreignKeyName: "workout_exercises_workout_id_fkey";
            columns: ["workout_id"];
            isOneToOne: false;
            referencedRelation: "workouts";
            referencedColumns: ["id"];
          },
        ];
      };
      exercise_sets: {
        Row: {
          id: string;
          exercise_id: string;
          user_id: string;
          position: number;
          reps: number;
          weight_kg: number | null;
          rpe: number | null;
        };
        Insert: {
          exercise_id: string;
          position: number;
          reps: number;
          weight_kg?: number | null;
          rpe?: number | null;
          user_id?: string;
        };
        Update: Partial<Database["public"]["Tables"]["exercise_sets"]["Row"]>;
        Relationships: [
          {
            foreignKeyName: "exercise_sets_exercise_id_fkey";
            columns: ["exercise_id"];
            isOneToOne: false;
            referencedRelation: "workout_exercises";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      save_workout: { Args: { payload: Json }; Returns: string };
    };
    Enums: {
      workout_category: WorkoutCategory;
      cardio_type: CardioType;
      workout_source: WorkoutSource;
    };
    CompositeTypes: { [_ in never]: never };
  };
};
