export const COMMON_CHORES = [
    { name: 'Vacuum the Floors', iconName: 'vaccum_icon',    image: require('../../assets/images/vaccum_icon.png'),   difficulty: 2, frequency: 'WEEKLY',  timesPerPeriod: 1 },
    { name: 'Do the Dishes',     iconName: 'dishes_icon',    image: require('../../assets/images/dishes_icon.png'),   difficulty: 1, frequency: 'DAILY',   timesPerPeriod: 1 },
    { name: 'Do the Laundry',    iconName: 'laundry_icon',   image: require('../../assets/images/laundry_icon.png'),  difficulty: 2, frequency: 'WEEKLY',  timesPerPeriod: 1 },
    { name: 'Take Out Trash',    iconName: 'trash_icon',     image: require('../../assets/images/trash_icon.png'),    difficulty: 1, frequency: 'WEEKLY',  timesPerPeriod: 2 },
    { name: 'Buy Groceries',     iconName: 'shop_icon',      image: require('../../assets/images/shop_icon.png'),     difficulty: 2, frequency: 'WEEKLY',  timesPerPeriod: 1 },
    { name: 'Clean Bathroom',    iconName: 'shower_icon',    image: require('../../assets/images/shower_icon.png'),   difficulty: 3, frequency: 'WEEKLY',  timesPerPeriod: 1 },
    { name: 'Clean Kitchen',     iconName: 'cleaning_icon',  image: require('../../assets/images/cleaning_icon.png'), difficulty: 2, frequency: 'WEEKLY',  timesPerPeriod: 2 },
    { name: 'Sweep the Floors',  iconName: 'mop_icon',       image: require('../../assets/images/mop_icon.png'),      difficulty: 1, frequency: 'WEEKLY',  timesPerPeriod: 2 },
    { name: 'Clean Windows',     iconName: 'dust_icon',      image: require('../../assets/images/dust_icon.png'),     difficulty: 2, frequency: 'MONTHLY', timesPerPeriod: 1 },
    { name: 'Cook a Meal',       iconName: 'cooking_icon',   image: require('../../assets/images/cooking_icon.png'),  difficulty: 2, frequency: 'DAILY',   timesPerPeriod: 1 },
];

export type CommonChore = typeof COMMON_CHORES[number];
export type CommonChoreName = CommonChore['name'];
