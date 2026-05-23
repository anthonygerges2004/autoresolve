import { createSlice } from '@reduxjs/toolkit';

const dashboardSlice = createSlice({
  name: 'dashboard',
  initialState: {
    userSearch: '',
    socketConnected: false,
    isOffline: typeof navigator !== 'undefined' ? navigator.onLine === false : false,
    syncTick: 0,
    usersSyncTick: 0,
    vehiclesSyncTick: 0,
    ticketsSyncTick: 0,
    paymentsSyncTick: 0,
    dashboardSyncTick: 0,
  },
  reducers: {
    setUserSearch(state, action) {
      state.userSearch = action.payload;
    },
    socketConnected(state) {
      state.socketConnected = true;
    },
    socketDisconnected(state) {
      state.socketConnected = false;
    },
    browserOnline(state) {
      state.isOffline = false;
    },
    browserOffline(state) {
      state.isOffline = true;
      state.socketConnected = false;
    },
    markRealtimeSync(state) {
      state.syncTick += 1;
    },
    markUsersSync(state) {
      state.usersSyncTick += 1;
      state.syncTick += 1;
    },
    markVehiclesSync(state) {
      state.vehiclesSyncTick += 1;
      state.syncTick += 1;
    },
    markTicketsSync(state) {
      state.ticketsSyncTick += 1;
      state.syncTick += 1;
    },
    markPaymentsSync(state) {
      state.paymentsSyncTick += 1;
      state.syncTick += 1;
    },
    markDashboardSync(state) {
      state.dashboardSyncTick += 1;
      state.syncTick += 1;
    },
  },
});

export const {
  setUserSearch,
  socketConnected,
  socketDisconnected,
  browserOnline,
  browserOffline,
  markRealtimeSync,
  markUsersSync,
  markVehiclesSync,
  markTicketsSync,
  markPaymentsSync,
  markDashboardSync,
} = dashboardSlice.actions;
export default dashboardSlice.reducer;
