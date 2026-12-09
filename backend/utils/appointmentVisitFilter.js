
/*
  One appointment record can contribute to:
  - The Telecaller who fixed it
  - The BA who actually visited it

  Visiting results use visitedDate.
*/

export const buildAppointmentVisitFilter = ({
  userId,
  role,
  visitedDate
}) => {
  const employeeFilter =
    role === "telecaller"
      ? {
        userId,
        fixedByRole: "telecaller",
        visitedByBaId: { $ne: null }
      }
      : {
        $or: [
          {
            userId,
            fixedByRole: { $ne: "telecaller" }
          },
          {
            fixedByRole: "telecaller",
            visitedByBaId: userId
          }
        ]
      };

  return {
    ...employeeFilter,
    isVisitedAppointment: true,
    ...(visitedDate ? { visitedDate } : {})
  };
};
