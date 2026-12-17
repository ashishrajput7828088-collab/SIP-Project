import { motion, useReducedMotion } from "framer-motion";

type StudyBuddyCardProps = {
  name: string;
  personality: string;
  image: string;
  selected: boolean;
  onSelect: () => void;
};

function StudyBuddyCard({
  name,
  personality,
  image,
  selected,
  onSelect,
}: StudyBuddyCardProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.button
      type="button"
      className={`buddy-card ${selected ? "selected" : ""}`}
      onClick={onSelect}
      whileHover={prefersReducedMotion ? undefined : { y: -6, scale: 1.015 }}
      whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
      transition={{ type: "spring", stiffness: 320, damping: 22 }}
    >
      {selected && (
        <motion.div
          className="selected-check"
          initial={{ scale: 0, rotate: -30 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 400, damping: 18 }}
        >
          ✓
        </motion.div>
      )}

      <div className="buddy-image-area">
        <motion.img
          src={image}
          alt={name}
          className="buddy-image"
          animate={
            prefersReducedMotion
              ? undefined
              : selected
                ? { y: [0, -8, 0], scale: 1.06 }
                : { y: [0, -4, 0], scale: 1 }
          }
          transition={
            prefersReducedMotion
              ? { duration: 0 }
              : {
                  y: {
                    duration: selected ? 2.4 : 3.6,
                    repeat: Infinity,
                    ease: "easeInOut",
                  },
                  scale: { duration: 0.25 },
                }
          }
        />
      </div>

      <div className="buddy-info">
        <h3>{name}</h3>
        <p>{personality}</p>
      </div>
    </motion.button>
  );
}

export default StudyBuddyCard;
