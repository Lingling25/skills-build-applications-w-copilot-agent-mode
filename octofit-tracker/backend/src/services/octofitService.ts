import { Activity, Team, User, Workout } from '../models/index.js';

export async function listActivities() {
  return Activity.find().lean();
}

export async function createActivity(input: unknown) {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    throw Object.assign(new Error('Activity request must be an object'), { status: 400 });
  }

  const { userId, teamId, type, minutes } = input as Record<string, unknown>;
  const validObjectId = (value: unknown): value is string =>
    typeof value === 'string' && /^[a-f\d]{24}$/i.test(value);

  if (!validObjectId(userId) || !validObjectId(teamId)) {
    throw Object.assign(new Error('Valid userId and teamId are required'), { status: 400 });
  }
  if (typeof type !== 'string' || type.trim().length === 0) {
    throw Object.assign(new Error('Activity type is required'), { status: 400 });
  }
  if (typeof minutes !== 'number' || !Number.isFinite(minutes) || minutes <= 0) {
    throw Object.assign(new Error('Activity minutes must be a positive number'), { status: 400 });
  }

  const [user, team] = await Promise.all([User.exists({ _id: userId }), Team.exists({ _id: teamId })]);
  if (!user || !team) {
    throw Object.assign(new Error('User or team not found'), { status: 404 });
  }

  return Activity.create({
    user: userId,
    team: teamId,
    type: type.trim(),
    minutes,
    points: minutes,
    occurredAt: new Date(),
  });
}

export async function listTeams() {
  return Team.find().lean();
}

export async function createTeam(input: unknown) {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    throw Object.assign(new Error('Team request must be an object'), { status: 400 });
  }

  const { name, mascot, members } = input as Record<string, unknown>;
  if (typeof name !== 'string' || name.trim().length === 0) {
    throw Object.assign(new Error('Team name is required'), { status: 400 });
  }
  if (typeof mascot !== 'string' || mascot.trim().length === 0) {
    throw Object.assign(new Error('Team mascot is required'), { status: 400 });
  }

  const memberIds: string[] = [];
  if (members !== undefined) {
    if (!Array.isArray(members)) {
      throw Object.assign(new Error('Team members must be an array of user IDs'), { status: 400 });
    }
    for (const memberId of members) {
      if (typeof memberId !== 'string' || !/^[a-f\d]{24}$/i.test(memberId)) {
        throw Object.assign(new Error('Team members must be valid user IDs'), { status: 400 });
      }
      if (!memberIds.includes(memberId)) memberIds.push(memberId);
    }
  }

  if (memberIds.length > 0) {
    const existingMembers = await User.find({ _id: { $in: memberIds } }).select('_id').lean();
    if (existingMembers.length !== memberIds.length) {
      throw Object.assign(new Error('One or more team members were not found'), { status: 404 });
    }
  }

  return Team.create({ name: name.trim(), mascot: mascot.trim(), members: memberIds });
}

export async function getLeaderboard() {
  const teams = await Team.aggregate<{ teamName: string; totalPoints: number }>([
    {
      $lookup: {
        from: Activity.collection.name,
        localField: '_id',
        foreignField: 'team',
        as: 'activities',
      },
    },
    {
      $project: {
        teamName: '$name',
        totalPoints: { $sum: '$activities.points' },
      },
    },
    { $sort: { totalPoints: -1, teamName: 1 } },
  ]);

  return teams.map(({ teamName, totalPoints }, index) => ({
    teamName,
    totalPoints,
    rank: index + 1,
  }));
}

export async function suggestWorkouts(userEmail: string) {
  const user = await User.findOne({ email: userEmail.trim().toLowerCase() }).lean();
  if (!user) {
    throw Object.assign(new Error('User not found'), { status: 404 });
  }

  const [recentActivity, workouts] = await Promise.all([
    Activity.findOne({ user: user._id }).sort({ occurredAt: -1 }).lean(),
    Workout.find().lean(),
  ]);
  const normalize = (value: string) => value.trim().toLowerCase();
  const goalFocus = normalize(user.fitnessGoal);
  const activityType = recentActivity ? normalize(recentActivity.type) : undefined;
  const activityFocus = activityType === 'run' || activityType === 'cycle' ? 'endurance' : activityType;
  const goalWorkouts = workouts.filter((workout) => normalize(workout.focus) === goalFocus);
  const activityWorkouts = activityFocus
    ? workouts.filter((workout) => normalize(workout.focus) === activityFocus)
    : [];
  const recommendations = goalWorkouts.length > 0 ? goalWorkouts : activityWorkouts;

  if (recommendations.length === 0) return [];

  const reason = goalWorkouts.length > 0
    ? recentActivity && activityFocus === goalFocus
      ? `Matches your ${user.fitnessGoal} goal and recent ${recentActivity.type} activity.`
      : `Matches your ${user.fitnessGoal} goal.`
    : `Matches your recent ${recentActivity?.type} activity.`;

  return recommendations.map((workout) => ({ ...workout, reason }));
}

export { User };
