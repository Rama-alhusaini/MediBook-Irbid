
import { auth, db } from "./firebase.js";

import {
    onAuthStateChanged,
    signOut
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";

import {
    collection,
    getDocs,
    doc,
    getDoc,
    query,
    orderBy
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

const appointmentsList = document.getElementById("appointmentsList");
const logoutBtn = document.getElementById("logoutBtn");

// Check whether the logged-in user is staff
onAuthStateChanged(auth, async (user) => {
    if (!user) {
        window.location.href = "login.html";
        return;
    }

    try {
        const userDoc = await getDoc(doc(db, "users", user.uid));

        if (!userDoc.exists() || userDoc.data().role !== "staff") {
            await signOut(auth);
            window.location.href = "login.html";
            return;
        }

        loadAppointments();

    } catch (error) {
        console.error("STAFF CHECK ERROR:", error);
        appointmentsList.textContent = "Unable to verify staff account.";
    }
});

// Load appointments from Firestore
async function loadAppointments() {
    try {
        appointmentsList.textContent = "Loading appointments...";

        const appointmentsQuery = query(
            collection(db, "appointments"),
            orderBy("createdAt", "desc")
        );

        const snapshot = await getDocs(appointmentsQuery);

        if (snapshot.empty) {
            appointmentsList.textContent = "No appointments found.";
            return;
        }

        appointmentsList.innerHTML = "";

        snapshot.forEach((appointmentDoc) => {
            const appointment = appointmentDoc.data();

            const card = document.createElement("div");
            card.className = "appointment-card";

            const title = document.createElement("h3");
            title.textContent = appointment.patientName || "Unknown Patient";

            const details = document.createElement("p");
            details.textContent =
                `Doctor: ${appointment.doctorName || "N/A"} | ` +
                `Date: ${appointment.appointmentDate || "N/A"} | ` +
                `Time: ${appointment.appointmentTime || "N/A"}`;

            const status = document.createElement("p");
            status.textContent = `Status: ${appointment.status || "N/A"}`;

            card.appendChild(title);
            card.appendChild(details);
            card.appendChild(status);

            appointmentsList.appendChild(card);
        });

    } catch (error) {
        console.error("APPOINTMENTS ERROR:", error);
        appointmentsList.textContent = "Could not load appointments.";
    }
}

// Logout
if (logoutBtn) {
    logoutBtn.addEventListener("click", async () => {
        try {
            await signOut(auth);
            window.location.href = "login.html";
        } catch (error) {
            console.error("LOGOUT ERROR:", error);
            alert("Logout failed.");
        }
    });
}
