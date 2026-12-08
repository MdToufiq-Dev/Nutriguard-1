import express from 'express';
import { generatePlan } from '../planner_engine/planner.ts';
import { buildGroceryList } from '../planner_engine/grocery.ts';
import { PlanModel } from '../db/models/plan.js';
import { MedicalProfileModel } from '../db/models/medicalProfile.js';
import { getDishes } from '../db/planner_db/db.ts';

const router = express.Router();

// Generate a new plan
router.post('/generate', async (req, res, next) => {
  try {
    const userId = req.user.id;
    const { numDays, targets } = req.body;

    // Fetch profile and dishes
    const profile = await MedicalProfileModel.getByUserId(userId);
    if (!profile) {
      return res.status(404).json({ error: { message: 'Profile not found' } });
    }

    const dishes = await getDishes();

    const plan = generatePlan(profile.profile, numDays || 7, targets, dishes);

    // Save to database using PlanModel (integrated model)
    const savedPlan = await PlanModel.create(userId, { plan_data: plan, status: 'draft' });

    res.status(201).json(savedPlan);
  } catch (error) {
    next(error);
  }
});

// Generate grocery list for a plan
router.post('/:planId/grocery-list', async (req, res, next) => {
  try {
    const userId = req.user.id;
    const { planId } = req.params;

    const plan = await PlanModel.getById(userId, planId);
    if (!plan) {
      return res.status(404).json({ error: { message: 'Plan not found' } });
    }

    // Assuming plan.selections exists in the saved plan data
    const selections = plan.plan_data?.days || []; // This needs to map correctly to DaySelection[]
    const dishes = await getDishes();
    const dishesById = new Map(dishes.map(d => [d.id, d]));

    const groceryList = buildGroceryList(selections, dishesById);

    res.json(groceryList);
  } catch (error) {
    next(error);
  }
});

export default router;
