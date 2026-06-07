import { ImageSourcePropType } from 'react-native';

export const CHORE_ICON_LIST: { name: string; image: ImageSourcePropType }[] = [
    { name: 'cleaning_icon',   image: require('../../assets/images/cleaning_icon.png') },
    { name: 'dishes_icon',     image: require('../../assets/images/dishes_icon.png') },
    { name: 'cooking_icon',    image: require('../../assets/images/cooking_icon.png') },
    { name: 'trash_icon',      image: require('../../assets/images/trash_icon.png') },
    { name: 'shop_icon',       image: require('../../assets/images/shop_icon.png') },
    { name: 'toilet_icon',     image: require('../../assets/images/toilet_icon.png') },
    { name: 'shower_icon',     image: require('../../assets/images/shower_icon.png') },
    { name: 'laundry_icon',    image: require('../../assets/images/laundry_icon.png') },
    { name: 'plant_icon',      image: require('../../assets/images/plant_icon.png') },
    { name: 'home_icon',       image: require('../../assets/images/home_icon.png') },
    { name: 'tasks_icon',      image: require('../../assets/images/tasks_icon.png') },
    { name: 'clothes_icon',    image: require('../../assets/images/clothes_icon.png') },
    { name: 'household_icon',  image: require('../../assets/images/household_icon.png') },
    { name: 'eletricity_icon', image: require('../../assets/images/eletricity_icon.png') },
    { name: 'pharmacy_icon',   image: require('../../assets/images/pharmacy_icon.png') },
    { name: 'dust_icon',       image: require('../../assets/images/dust_icon.png') },
    { name: 'hammer_icon',     image: require('../../assets/images/hammer_icon.png') },
    { name: 'mop_icon',        image: require('../../assets/images/mop_icon.png') },
    { name: 'vaccum_icon',     image: require('../../assets/images/vaccum_icon.png') },
    { name: 'tasktbd_icon',    image: require('../../assets/images/tasktbd_icon.png') },
];

export const DEFAULT_CHORE_ICON = 'cleaning_icon';

export function getChoreImage(iconName: string): ImageSourcePropType {
    return (
        CHORE_ICON_LIST.find(i => i.name === iconName)?.image ??
        require('../../assets/images/cleaning_icon.png')
    );
}
