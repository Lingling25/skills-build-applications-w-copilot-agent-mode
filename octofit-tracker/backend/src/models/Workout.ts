import { Schema, model } from 'mongoose';

const workoutSchema = new Schema({
  title: String,
  focus: { type: String, required: true, trim: true },
  minutes: {
    type: Number,
    required: true,
    validate: { validator: (value: number) => value > 0, message: 'Minutes must be greater than zero' },
  },
  difficulty: { type: String, required: true, trim: true },
});

export const Workout = model('Workout', workoutSchema);
