import React, { useState, useEffect } from "react";
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import {
  TrendingUp,
  Users,
  Activity,
  FileText,
  MapPin,
  RefreshCw,
  UserCheck,
  DollarSign,
  Clock,
  CheckCircle,
  XCircle,
} from "lucide-react";

const API_BASE_URL = "https://client-backend-luuu.onrender.com";

const Dashboard = () => {
  const [currentPage, setCurrentPage] = useState("analytics");
  const [analyticsData, setAnalyticsData] = useState(null);
  const [clients, setClients] = useState([]);
  const [users, setUsers] = useState([]);
  const [userExpenses, setUserExpenses] = useState({}); // NEW
  const [userClockIns, setUserClockIns] = useState({}); // NEW
  const [locationLogs, setLocationLogs] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [syncStatus, setSyncStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // ===== Auth / Admin check =====
  const token = localStorage.getItem("token");
  if (!token) {
    window.location.href = "/login";
  }
  let payload;
  try {
    payload = JSON.parse(atob(token.split(".")[1]));
  } catch (e) {
    alert("Invalid token. Please login again.");
    localStorage.removeItem("token");
    window.location.href = "/login";
  }

  if (!payload?.isAdmin) {
    alert("Unauthorized – Admin access only");
    localStorage.removeItem("token");
    window.location.href = "/login";
  }

  // ===== Data fetching =====
  useEffect(() => {
    fetchData();
  }, [currentPage, selectedUser]);
  // Auto-refresh users every 60 seconds to update clock-in status
useEffect(() => {
  const interval = setInterval(() => {
    if (currentPage === "users") {
      fetchUsers();   // refresh only when on Users page
    }
  }, 60000); // 1 minute

  return () => clearInterval(interval);
}, [currentPage]);


  const fetchData = async () => {
    setLoading(true);
    setError(null);

    try {
      if (currentPage === "analytics") {
        await Promise.all([fetchAnalytics(), fetchSyncStatus()]);
      } else if (currentPage === "clients") {
        await fetchClients();
      } else if (currentPage === "users") {
        await fetchUsers();
        await fetchAllUserExpenses(); // NEW
      } else if (currentPage === "userLogs") {
        await fetchUserLogs();
      }
    } catch (err) {
      console.error("Error fetching data:", err);
      setError(err.message);
    }

    setLoading(false);
  };

  // NEW: Fetch expenses for all users
  const fetchAllUserExpenses = async () => {
  try {
    console.log("Fetching expenses…");

    const response = await fetch(`${API_BASE_URL}/admin/expenses/summary`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    const data = await response.json();
    console.log("Expenses API Response:", data);

    const map = {};
    (data.summary || []).forEach((row) => {
      map[row.id] = Number(row.total_expense) || 0;
    });

    console.log("Mapped Expenses:", map);
    setUserExpenses(map);
  } catch (err) {
    console.error("Failed to fetch expenses:", err);
  }
};


  const fetchAnalytics = async () => {
    try {
      const analyticsRes = await fetch(`${API_BASE_URL}/admin/analytics`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!analyticsRes.ok) throw new Error("Failed to fetch analytics");

      const data = await analyticsRes.json();

      const clientsRes = await fetch(
        `${API_BASE_URL}/admin/clients?limit=10000`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      const clientsData = await clientsRes.json();
      const allClients = clientsData.clients || [];

      const stats = {
        totalClients: parseInt(data.clients.total_clients),
        activeClients: parseInt(data.clients.active_clients),
        withCoordinates: parseInt(data.clients.clients_with_location),
        uniquePincodes: parseInt(data.clients.unique_pincodes),
        totalUsers: parseInt(data.users.total_users),
        totalLogs: parseInt(data.locations.total_logs),
        coordinatesCoverage:
          data.clients.total_clients > 0
            ? (
                (data.clients.clients_with_location /
                  data.clients.total_clients) *
                100
              ).toFixed(1)
            : 0,
      };

      const trends = calculateTrends(allClients);
      const distribution = calculateDistribution(allClients);

      setAnalyticsData({ stats, trends, distribution });
    } catch (err) {
      console.error("Analytics error:", err);
      setError("Failed to load analytics. Make sure you have a valid token.");
    }
  };

  const fetchClients = async () => {
    try {
      const response = await fetch(
        `${API_BASE_URL}/admin/clients?limit=1000`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      if (!response.ok) throw new Error("Failed to fetch clients");

      const data = await response.json();
      setClients(data.clients || []);
    } catch (err) {
      console.error("Clients error:", err);
      setError("Failed to load clients. Make sure you have a valid token.");
    }
  };

  const fetchUsers = async () => {
  try {
    const response = await fetch(`${API_BASE_URL}/admin/users?limit=1000`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!response.ok) throw new Error("Failed to fetch users");

    const data = await response.json();
    const fetchedUsers = data.users || [];
    setUsers(fetchedUsers);

    // Fetch clock-in (active) status for each user
    const clockStatusMap = {};

    for (const user of fetchedUsers) {
      try {
        const res = await fetch(`${API_BASE_URL}/admin/clock-status/${user.id}`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (res.ok) {
          const result = await res.json();
          clockStatusMap[user.id] = {
            clocked_in: result.clocked_in,   // true/false
            last_seen: result.last_seen      // timestamp or null
          };
        }
      } catch (err) {
        console.error(`Clock-status fetch failed → User: ${user.id}`);
      }
    }

    setUserClockIns(clockStatusMap);
  } catch (err) {
    console.error("Users error:", err);
    setError("Failed to load users. Make sure you have a valid token.");
  }
};


  const fetchSyncStatus = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/sync/latest`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!response.ok) throw new Error("Failed to fetch sync status");

      const data = await response.json();
      setSyncStatus(data.lastSync);
    } catch (err) {
      console.error("Sync status error:", err);
      setSyncStatus(null);
    }
  };

  const fetchUserLogs = async () => {
    if (!selectedUser?.id) return;
    try {
      const response = await fetch(
        `${API_BASE_URL}/admin/location-logs/${selectedUser.id}?limit=200`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      if (!response.ok) throw new Error("Failed to fetch location logs");

      const data = await response.json();
      setLocationLogs(data.logs || []);
    } catch (err) {
      console.error("Location logs error:", err);
      setError(
        "Failed to load location logs. Make sure you have a valid token."
      );
      setLocationLogs([]);
    }
  };

  const calculateTrends = (clients) => {
    const monthlyData = {};

    clients.forEach((client) => {
      const date = new Date(client.created_at);
      const monthKey = `${date.getFullYear()}-${String(
        date.getMonth() + 1
      ).padStart(2, "0")}`;

      if (!monthlyData[monthKey]) {
        monthlyData[monthKey] = {
          month: monthKey,
          clients: 0,
          active: 0,
          withLocation: 0,
        };
      }

      monthlyData[monthKey].clients++;
      if (client.status === "active") monthlyData[monthKey].active++;
      if (client.latitude && client.longitude)
        monthlyData[monthKey].withLocation++;
    });

    return Object.values(monthlyData)
      .sort((a, b) => a.month.localeCompare(b.month))
      .slice(-6)
      .map((data) => ({
        month: new Date(data.month + "-01").toLocaleDateString("en-US", {
          month: "short",
        }),
        clients: data.clients,
        active: data.active,
        withLocation: data.withLocation,
      }));
  };

  const calculateDistribution = (clients) => {
    const pincodeCount = {};

    clients.forEach((client) => {
      const pincode = client.pincode || "Unknown";
      pincodeCount[pincode] = (pincodeCount[pincode] || 0) + 1;
    });

    return Object.entries(pincodeCount)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, value]) => ({ name: `Pin: ${name}`, value }));
  };

  const COLORS = ["#3b82f6", "#8b5cf6", "#ec4899", "#f59e0b", "#10b981"];

  const StatCard = ({ title, value, subtitle, icon: Icon, color = "blue" }) => (
    <div className="bg-white rounded-lg shadow-md p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-medium text-gray-600">{title}</h3>
        <Icon className={`w-5 h-5 text-${color}-500`} />
      </div>
      <div className="flex items-baseline">
        <p className="text-3xl font-bold text-gray-900">
          {typeof value === "number" ? value.toLocaleString() : value}
        </p>
      </div>
      {subtitle && <p className="text-sm text-gray-500 mt-2">{subtitle}</p>}
    </div>
  );

  const AnalyticsPage = () => {
    if (!analyticsData) return null;
    const { stats, trends, distribution } = analyticsData;

    return (
      <div className="space-y-6">
        {syncStatus && (
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 flex items-center justify-between">
            <div className="flex items-center">
              <RefreshCw className="w-5 h-5 text-blue-500 mr-3" />
              <div>
                <p className="text-sm font-medium text-blue-900">
                  Last Tally Sync
                </p>
                <p className="text-xs text-blue-600">
                  {new Date(syncStatus.completedAt).toLocaleString()} -{" "}
                  {syncStatus.new} new, {syncStatus.updated} updated
                </p>
              </div>
            </div>
            <button
              onClick={fetchData}
              className="px-3 py-1 bg-blue-500 text-white text-sm rounded hover:bg-blue-600 transition-colors"
            >
              Refresh
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <StatCard
            title="Total Clients"
            value={stats.totalClients}
            subtitle="All registered clients"
            icon={Users}
            color="blue"
          />
          <StatCard
            title="Active Clients"
            value={stats.activeClients}
            subtitle={`${(
              (stats.activeClients / stats.totalClients) *
              100
            ).toFixed(0)}% of total`}
            icon={Activity}
            color="green"
          />
          <StatCard
            title="Total Users"
            value={stats.totalUsers}
            subtitle="System users"
            icon={UserCheck}
            color="purple"
          />
          <StatCard
            title="Location Coverage"
            value={`${stats.coordinatesCoverage}%`}
            subtitle={`${stats.withCoordinates} with coordinates`}
            icon={MapPin}
            color="orange"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="bg-gradient-to-br from-blue-500 to-blue-600 rounded-lg shadow-md p-6 text-white">
            <h3 className="text-sm font-medium opacity-90">Unique Pincodes</h3>
            <p className="text-3xl font-bold mt-2">{stats.uniquePincodes}</p>
            <p className="text-xs opacity-75 mt-2">Service areas covered</p>
          </div>
          <div className="bg-gradient-to-br from-green-500 to-green-600 rounded-lg shadow-md p-6 text-white">
            <h3 className="text-sm font-medium opacity-90">Location Logs</h3>
            <p className="text-3xl font-bold mt-2">
              {stats.totalLogs.toLocaleString()}
            </p>
            <p className="text-xs opacity-75 mt-2">Total tracking records</p>
          </div>
          <div className="bg-gradient-to-br from-purple-500 to-purple-600 rounded-lg shadow-md p-6 text-white">
            <h3 className="text-sm font-medium opacity-90">Inactive Clients</h3>
            <p className="text-3xl font-bold mt-2">
              {stats.totalClients - stats.activeClients}
            </p>
            <p className="text-xs opacity-75 mt-2">Require attention</p>
          </div>
          <div className="bg-gradient-to-br from-orange-500 to-orange-600 rounded-lg shadow-md p-6 text-white">
            <h3 className="text-sm font-medium opacity-90">Missing Coords</h3>
            <p className="text-3xl font-bold mt-2">
              {stats.totalClients - stats.withCoordinates}
            </p>
            <p className="text-xs opacity-75 mt-2">Need geocoding</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-lg shadow-md p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">
              Client Growth Trends
            </h3>
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={trends}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="month" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="clients"
                  stroke="#3b82f6"
                  strokeWidth={2}
                  name="Total Clients"
                />
                <Line
                  type="monotone"
                  dataKey="active"
                  stroke="#10b981"
                  strokeWidth={2}
                  name="Active"
                />
                <Line
                  type="monotone"
                  dataKey="withLocation"
                  stroke="#8b5cf6"
                  strokeWidth={2}
                  name="With Location"
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="bg-white rounded-lg shadow-md p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">
              Distribution by Pincode (Top 5)
            </h3>
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie
                  data={distribution}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={({ name, percent }) =>
                    `${name} (${(percent * 100).toFixed(0)}%)`
                  }
                  outerRadius={100}
                  fill="#8884d8"
                  dataKey="value"
                >
                  {distribution.map((entry, index) => (
                    <Cell
                      key={`cell-${index}`}
                      fill={COLORS[index % COLORS.length]}
                    />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-md p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">
            Monthly Client Acquisition
          </h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={trends}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="month" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Bar dataKey="clients" fill="#3b82f6" name="New Clients" />
              <Bar dataKey="active" fill="#10b981" name="Active" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    );
  };

  const ClientsPage = () => (
    <div className="space-y-6">
      <div className="bg-white rounded-lg shadow-md p-6">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-bold text-gray-900">All Clients</h2>
          <div className="flex gap-3">
            <button
              onClick={fetchClients}
              className="px-4 py-2 bg-gray-500 text-white rounded-lg hover:bg-gray-600 transition-colors flex items-center"
            >
              <RefreshCw className="w-4 h-4 mr-2" />
              Refresh
            </button>
            <button className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors">
              Export CSV
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          <div className="bg-blue-50 rounded-lg p-4">
            <p className="text-sm text-gray-600">Total Clients</p>
            <p className="text-2xl font-bold text-blue-600">
              {clients.length}
            </p>
          </div>
          <div className="bg-green-50 rounded-lg p-4">
            <p className="text-sm text-gray-600">Active</p>
            <p className="text-2xl font-bold text-green-600">
              {clients.filter((c) => c.status === "active").length}
            </p>
          </div>
          <div className="bg-purple-50 rounded-lg p-4">
            <p className="text-sm text-gray-600">With Location</p>
            <p className="text-2xl font-bold text-purple-600">
              {clients.filter((c) => c.latitude && c.longitude).length}
            </p>
          </div>
          <div className="bg-orange-50 rounded-lg p-4">
            <p className="text-sm text-gray-600">Pincodes</p>
            <p className="text-2xl font-bold text-orange-600">
              {
                new Set(
                  clients.filter((c) => c.pincode).map((c) => c.pincode)
                ).size
              }
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Client
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Contact
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Location
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Status
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Created
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {clients.length === 0 ? (
                <tr>
                  <td
                    colSpan="5"
                    className="px-6 py-8 text-center text-gray-500"
                  >
                    No clients found
                  </td>
                </tr>
              ) : (
                clients.map((client) => (
                  <tr key={client.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center">
                        <div className="w-10 h-10 rounded-full bg-blue-500 flex items-center justify-center text-white font-semibold">
                          {client.name.substring(0, 2).toUpperCase()}
                        </div>
                        <div className="ml-4">
                          <div className="text-sm font-medium text-gray-900">
                            {client.name}
                          </div>
                          {client.tally_guid && (
                            <div className="text-xs text-gray-400">
                              Tally Synced
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-sm text-gray-900">
                        {client.email || "-"}
                      </div>
                      <div className="text-sm text-gray-500">
                        {client.phone || "-"}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-sm text-gray-900">
                        {client.pincode ? (
                          <span className="inline-flex items-center">
                            <MapPin className="w-3 h-3 mr-1 text-green-500" />
                            {client.pincode}
                          </span>
                        ) : (
                          <span className="text-gray-400">No pincode</span>
                        )}
                      </div>
                      <div className="text-xs text-gray-500">
                        {client.latitude && client.longitude
                          ? "✓ Coordinates"
                          : "✗ No coordinates"}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span
                        className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${
                          client.status === "active"
                            ? "bg-green-100 text-green-800"
                            : "bg-red-100 text-red-800"
                        }`}
                      >
                        {client.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {new Date(client.created_at).toLocaleDateString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );

  const handleViewUserLogs = (user) => {
    setSelectedUser(user);
    setCurrentPage("userLogs");
  };

  const UsersPage = () => (
    <div className="space-y-6">
      <div className="bg-white rounded-lg shadow-md p-6">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-bold text-gray-900">All Users</h2>
          <div className="flex gap-3">
            <button
              onClick={fetchUsers}
              className="px-4 py-2 bg-gray-500 text-white rounded-lg hover:bg-gray-600 transition-colors flex items-center"
            >
              <RefreshCw className="w-4 h-4 mr-2" />
              Refresh
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          <div className="bg-blue-50 rounded-lg p-4">
            <p className="text-sm text-gray-600">Total Users</p>
            <p className="text-2xl font-bold text-blue-600">{users.length}</p>
          </div>
          <div className="bg-green-50 rounded-lg p-4">
            <p className="text-sm text-gray-600">Clocked In Today</p>
            <p className="text-2xl font-bold text-green-600">
              {Object.values(userClockIns).filter((c) => c !== null).length}
            </p>
          </div>
          <div className="bg-purple-50 rounded-lg p-4">
            <p className="text-sm text-gray-600">With Pincode</p>
            <p className="text-2xl font-bold text-purple-600">
              {users.filter((u) => u.pincode).length}
            </p>
          </div>
          <div className="bg-orange-50 rounded-lg p-4">
            <p className="text-sm text-gray-600">Total Expenses</p>
            <p className="text-2xl font-bold text-orange-600">
              ₹
              {Object.values(userExpenses)
                .reduce((sum, val) => sum + (val || 0), 0)
                .toLocaleString()}
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  User
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Email
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Clock Status
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Total Expenses
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Pincode
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {users.length === 0 ? (
                <tr>
                  <td
                    colSpan="6"
                    className="px-6 py-8 text-center text-gray-500"
                  >
                    No users found
                  </td>
                </tr>
              ) : (
                users.map((user) => (
                  <tr key={user.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center">
                        <div className="w-10 h-10 rounded-full bg-purple-500 flex items-center justify-center text-white font-semibold">
                          {(user.full_name || user.email)
                            .substring(0, 2)
                            .toUpperCase()}
                        </div>
                        <div className="ml-4">
                          <div className="text-sm font-medium text-gray-900">
                            {user.full_name || "No name"}
                          </div>
                          <div className="text-xs text-gray-400">
                            {user.id.substring(0, 8)}...
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-sm text-gray-900">
                        {user.email}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      {userClockIns[user.id] && userClockIns[user.id].last_seen ? (
  <div className="flex items-center text-green-600">
    <CheckCircle className="w-4 h-4 mr-1" />
    <span className="text-sm">
      {new Date(userClockIns[user.id].last_seen).toLocaleTimeString()}
    </span>
  </div>
) : (
  <div className="flex items-center text-gray-400">
    <XCircle className="w-4 h-4 mr-1" />
    <span className="text-sm">Not clocked in</span>
  </div>
)}
                    </td>

                    <td className="px-6 py-4 whitespace-nowrap">
  <div className="text-sm font-semibold text-gray-900">
    ₹ {userExpenses[user.id] ? userExpenses[user.id].toLocaleString() : 0}
  </div>
</td>


                    <td className="px-6 py-4 whitespace-nowrap">
                      {user.pincode ? (
                        <span className="inline-flex items-center text-sm">
                          <MapPin className="w-3 h-3 mr-1 text-green-500" />
                          {user.pincode}
                        </span>
                      ) : (
                        <span className="text-sm text-gray-400">No pincode</span>
                      )}
                    </td>

                    <td className="px-6 py-4 whitespace-nowrap text-sm">
                      <button
                        onClick={() => handleViewUserLogs(user)}
                        className="text-blue-600 hover:underline"
                      >
                        View logs
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );

  const UserLogsPage = () => (
    <div className="space-y-6">
      <div className="bg-white rounded-lg shadow-md p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <button
              onClick={() => setCurrentPage("users")}
              className="text-blue-600 hover:underline text-sm mb-2"
            >
              ← Back to Users
            </button>
            <h2 className="text-2xl font-bold text-gray-900">
              Location Logs{" "}
              {selectedUser ? `- ${selectedUser.full_name || selectedUser.email}` : ""}
            </h2>
            {selectedUser && (
              <p className="text-sm text-gray-500">
                User ID: {selectedUser.id.substring(0, 8)}...
              </p>
            )}
          </div>
          <button
            onClick={fetchUserLogs}
            className="px-4 py-2 bg-gray-500 text-white rounded-lg hover:bg-gray-600 transition-colors flex items-center"
          >
            <RefreshCw className="w-4 h-4 mr-2" />
            Refresh
          </button>
        </div>

        {locationLogs.length === 0 ? (
          <div className="py-8 text-center text-gray-500">
            No location logs found for this user.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Time
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Coordinates
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Pincode
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Activity
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Accuracy
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Battery
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Notes
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {locationLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 text-sm text-gray-900 whitespace-nowrap">
                      {new Date(log.timestamp).toLocaleString()}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-900">
                      {log.latitude}, {log.longitude}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-900">
                      {log.pincode || "-"}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-900">
                      {log.activity || "-"}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-900">
                      {log.accuracy != null ? `${log.accuracy} m` : "-"}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-900">
                      {log.battery != null ? `${log.battery}%` : "-"}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-900">{log.notes || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-100">
      <nav className="bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16">
            <div className="flex">
              <div className="flex-shrink-0 flex items-center">
                <Activity className="w-8 h-8 text-blue-500" />
                <span className="ml-2 text-xl font-bold text-gray-900">
                  Admin Dashboard
                </span>
              </div>
              <div className="ml-10 flex space-x-4 items-center">
                <button
                  onClick={() => setCurrentPage("analytics")}
                  className={`px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                    currentPage === "analytics"
                      ? "bg-blue-100 text-blue-700"
                      : "text-gray-600 hover:bg-gray-100"
                  }`}
                >
                  <TrendingUp className="w-4 h-4 inline mr-2" />
                  Analytics
                </button>
                <button
                  onClick={() => setCurrentPage("clients")}
                  className={`px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                    currentPage === "clients"
                      ? "bg-blue-100 text-blue-700"
                      : "text-gray-600 hover:bg-gray-100"
                  }`}
                >
                  <FileText className="w-4 h-4 inline mr-2" />
                  Clients
                </button>
                <button
                  onClick={() => setCurrentPage("users")}
                  className={`px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                    currentPage === "users"
                      ? "bg-blue-100 text-blue-700"
                      : "text-gray-600 hover:bg-gray-100"
                  }`}
                >
                  <Users className="w-4 h-4 inline mr-2" />
                  Users
                </button>
              </div>
            </div>

            <div className="flex items-center">
              <button
                onClick={() => {
                  localStorage.removeItem("token");
                  window.location.href = "/login";
                }}
                className="px-3 py-2 rounded-md text-sm font-medium text-red-600 hover:bg-red-100 transition-colors"
              >
                Logout
              </button>
            </div>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6">
            <p className="text-red-800 text-sm">
              <strong>Error:</strong> {error}
            </p>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center h-64">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500"></div>
          </div>
        ) : currentPage === "analytics" ? (
          <AnalyticsPage />
        ) : currentPage === "clients" ? (
          <ClientsPage />
        ) : currentPage === "users" ? (
          <UsersPage />
        ) : currentPage === "userLogs" ? (
          <UserLogsPage />
        ) : (
          <AnalyticsPage />
        )}
      </main>
    </div>
  );
};

export default Dashboard;
