// true: Dienstwünsche aktiv und als Startseite; false: normale Startseite.
const _DIENSTWUENSCHE_AKTIV = true;

window._initApp = async function(u) {
    _injectPremiumStyles();

    const entryDateInput = document.getElementById("_d");
    _enableDatePickerOnField(entryDateInput);
    entryDateInput.value = _dateToLocalIso(new Date());

    const isGuestAccount = String(u.email || "").trim().toLowerCase() === "gast@ssv.de";
    const hasDutyWishesAccess = _DIENSTWUENSCHE_AKTIV && !isGuestAccount;

    document.getElementById("_login_layout").style.display = "none";
    document.getElementById("_la").style.display = "none";
    document.getElementById("_start").style.display = isGuestAccount || _DIENSTWUENSCHE_AKTIV ? "none" : "block";
    document.getElementById("_a").style.display = isGuestAccount ? "block" : "none";
    document.getElementById("_dw").style.display = hasDutyWishesAccess && _DIENSTWUENSCHE_AKTIV ? "block" : "none";
    document.getElementById("_ndw").style.display = hasDutyWishesAccess ? "block" : "none";
    if (isGuestAccount) {
        document.getElementById("_an").style.display = "none";
        document.getElementById("_met").style.display = "none";
        document.getElementById("_ls").style.display = "none";
        document.querySelectorAll("._pw_trigger, ._entries_duty_summary").forEach(el => { el.style.display = "none"; });
        document.getElementById("_au").placeholder = "Name der Aufsicht";
        document.getElementById("_au").setAttribute("autocomplete", "off");
    }
    document.getElementById("_n_start").classList.toggle("_ax", !_DIENSTWUENSCHE_AKTIV);
    document.getElementById("_ndw").classList.toggle("_ax", hasDutyWishesAccess && _DIENSTWUENSCHE_AKTIV);
    
    document.querySelectorAll("._cur_user").forEach(el => el.textContent = u.email);
    const guestNameInput = document.getElementById("_g");
    guestNameInput.required = isGuestAccount;
    document.querySelector('label[for="_g"]').textContent = isGuestAccount ? "Name Gastschütze *" : "Name Gastschütze";
    
    document.querySelectorAll("._lo_btn").forEach(btn => {
        btn.onclick = async () => {
            await window._c.auth.signOut();
            location.reload();
        };
    });
    
    if (!isGuestAccount) {
        const { data: p } = await window._c.from('profiles').select('is_admin').eq('id', u.id).maybeSingle();
        if (p && p.is_admin) {
            document.getElementById("_an").style.display = "flex";
            _loadAdminPanel();
        } else {
            document.getElementById("_an").style.display = "flex";
            document.getElementById("_na").style.display = "none";
        }
    }
    
    _startInactivityTimer();
    if (!isGuestAccount) _updateDatalists();
    _loadUserEntries(u);
    if (!isGuestAccount) {
        _loadWaffen(u);
        _initStartDutyFeatures(u);
        _initAutoAufsicht();
    }
    if (hasDutyWishesAccess) _initDutyWishes(u);
    
    document.getElementById("_n_start").onclick = () => {
        if (isGuestAccount) return;
        document.getElementById("_start").style.display = "block";
        document.getElementById("_a").style.display = "none";
        document.getElementById("_dw").style.display = "none";
        document.getElementById("_av").style.display = "none";
        document.getElementById("_n_start").classList.add("_ax");
        document.getElementById("_nu").classList.remove("_ax");
        document.getElementById("_ndw").classList.remove("_ax");
        document.getElementById("_na").classList.remove("_ax");
    };

    document.getElementById("_nu").onclick = () => {
        document.getElementById("_start").style.display = "none";
        document.getElementById("_av").style.display = "none";
        document.getElementById("_dw").style.display = "none";
        document.getElementById("_a").style.display = "block";
        entryDateInput.value = _dateToLocalIso(new Date());
        document.getElementById("_nu").classList.add("_ax");
        document.getElementById("_ndw").classList.remove("_ax");
        document.getElementById("_na").classList.remove("_ax");
        document.getElementById("_n_start").classList.remove("_ax");
    };

    document.getElementById("_ndw").onclick = () => {
        if (!hasDutyWishesAccess) return;
        document.getElementById("_start").style.display = "none";
        document.getElementById("_a").style.display = "none";
        document.getElementById("_dw").style.display = "block";
        document.getElementById("_av").style.display = "none";
        document.getElementById("_ndw").classList.add("_ax");
        document.getElementById("_nu").classList.remove("_ax");
        document.getElementById("_na").classList.remove("_ax");
        document.getElementById("_n_start").classList.remove("_ax");
    };

    document.getElementById("_na").onclick = () => {
        if (isGuestAccount) return;
        document.getElementById("_start").style.display = "none";
        document.getElementById("_a").style.display = "none";
        document.getElementById("_dw").style.display = "none";
        document.getElementById("_av").style.display = "block";
        document.getElementById("_na").classList.add("_ax");
        document.getElementById("_nu").classList.remove("_ax");
        document.getElementById("_n_start").classList.remove("_ax");
        document.getElementById("_ndw").classList.remove("_ax");
        _refreshOpenRequests();
    };

    document.getElementById("_sb").onclick = _saveEntry;
    document.getElementById("_save_w_btn").onclick = async () => { await _saveWaffe(u); };
    
    document.getElementById("_btn_cancel_delete").onclick = window._hideDeleteModal;
    document.getElementById("_btn_confirm_delete").onclick = window._confirmDeleteAction;

    // === LOGIK FÜR PASSWORT ÄNDERN MODAL ===
    document.querySelectorAll("._pw_trigger").forEach(el => {
        el.onclick = () => {
            if (isGuestAccount) return;
            document.getElementById("_pw_old").value = "";
            document.getElementById("_pw_new").value = "";
            document.getElementById("_pw_modal").style.display = "flex";
        };
    });

    document.getElementById("_btn_cancel_pw").onclick = () => {
        document.getElementById("_pw_modal").style.display = "none";
    };

    document.getElementById("_btn_confirm_pw").onclick = async () => {
        if (isGuestAccount) return;
        const oldPw = document.getElementById("_pw_old").value;
        const newPw = document.getElementById("_pw_new").value;
        
        if (!oldPw || !newPw) return _toast("Bitte beide Felder ausfüllen!", "error");
        if (newPw.length < 8) return _toast("Das neue Passwort muss mindestens 8 Zeichen lang sein.", "error");
        
        const btn = document.getElementById("_btn_confirm_pw");
        btn.disabled = true;
        btn.innerHTML = `<span class="_spinner"></span>...`;

        try {
            const { error: verifyError } = await window._c.auth.signInWithPassword({
                email: u.email,
                password: oldPw
            });
            if (verifyError) {
                _toast("Das aktuelle Passwort ist falsch oder die Anmeldung muss erneuert werden.", "error");
                return;
            }

            const { error } = await window._c.auth.updateUser({ password: newPw });
            if (error) {
                _toast(`Passwort konnte nicht geändert werden: ${error.message}`, "error");
                return;
            }

            _toast("Passwort erfolgreich geändert.", "success");
            document.getElementById("_pw_modal").style.display = "none";
            document.getElementById("_pw_old").value = "";
            document.getElementById("_pw_new").value = "";
        } catch (error) {
            _toast(`Passwort konnte nicht geändert werden: ${error.message || "Verbindungsfehler"}`, "error");
        } finally {
            btn.disabled = false;
            btn.innerHTML = "Passwort ändern";
        }
    };
};

function _normalizeDutyName(name) {
    return String(name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .toLowerCase().replace(/ß/g, "ss").replace(/[^a-z0-9]/g, "");
}

function _parseDutyScheduleDate(value) {
    const text = String(value || "").trim();
    let match = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (match) {
        const [, day, month, year] = match;
        const parsed = new Date(Number(year), Number(month) - 1, Number(day));
        if (parsed.getFullYear() === Number(year) && parsed.getMonth() === Number(month) - 1 && parsed.getDate() === Number(day)) {
            return parsed;
        }
        return null;
    }
    match = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return null;
    const [, year, month, day] = match;
    const parsed = new Date(Number(year), Number(month) - 1, Number(day));
    return parsed.getFullYear() === Number(year) && parsed.getMonth() === Number(month) - 1 && parsed.getDate() === Number(day)
        ? parsed
        : null;
}

function _initStartDutyFeatures(user) {
    const modal = document.getElementById("_duty_check_modal");
    const dateInput = document.getElementById("_duty_check_date");
    const commentInput = document.getElementById("_duty_check_comment");
    const submitButton = document.getElementById("_submit_duty_check");
    const closeModal = () => { modal.style.display = "none"; };

    _enableDatePickerOnField(dateInput);
    dateInput.max = _dateToLocalIso(new Date());
    dateInput.onchange = () => {
        if (!dateInput.value) return;
        if (dateInput.value > _dateToLocalIso(new Date())) {
            dateInput.value = "";
            _toast("Eine Dienst-Rückmeldung ist nur am selben Tag oder als Nachmeldung für einen vergangenen Dienst möglich.", "error");
            return;
        }
        const weekday = new Date(`${dateInput.value}T00:00:00`).getDay();
        if (weekday !== 0 && weekday !== 5) {
            dateInput.value = "";
            _toast("Dienst-Rückmeldungen sind nur für Freitag und Sonntag möglich.", "error");
        }
    };
    document.getElementById("_open_duty_check").onclick = () => {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        dateInput.value = today.getDay() === 0 || today.getDay() === 5 ? _dateToLocalIso(today) : "";
        dateInput.max = _dateToLocalIso(new Date());
        document.getElementById("_duty_check_type").value = "";
        commentInput.value = "";
        modal.style.display = "flex";
    };
    document.getElementById("_cancel_duty_check").onclick = closeModal;
    submitButton.onclick = () => _submitDutyAttendance(user);
    _loadUpcomingDuties(user);
}

async function _loadUpcomingDuties(user) {
    const loginName = _normalizeDutyName(String(user.email || "").split("@")[0]);
    const today = _dateToLocalIso(new Date());
    const schedules = [
        {
            table: "Standaufsichten",
            dateColumns: [
                { date: "Freitag", member: "aufsicht 1" },
                { date: "Sonntag", member: "aufsicht 2" }
            ],
            outputs: document.querySelectorAll('[data-duty-next="standaufsicht"]')
        },
        {
            table: "Wirtschaftsdienste",
            dateColumns: [
                { date: "Freitag", member: ["dienst1", "dienst 1"] },
                { date: "Sonntag", member: ["dienst 2", "dienst2"] }
            ],
            outputs: document.querySelectorAll('[data-duty-next="wirtschaftsdienst"]')
        }
    ];
    const errors = [];

    await Promise.all(schedules.map(async schedule => {
        let timeoutId;
        try {
            const request = window._c.from(schedule.table).select("*");
            const timeout = new Promise((_, reject) => {
                timeoutId = setTimeout(() => reject(new Error("Zeitüberschreitung beim Laden.")), 15000);
            });
            const { data, error } = await Promise.race([request, timeout]);
            if (error) {
                console.error(`Nächste Dienste aus ${schedule.table} konnten nicht geladen werden:`, error);
                schedule.outputs.forEach(output => { output.textContent = "Nicht verfügbar"; });
                errors.push(`${schedule.table}: ${error.message}`);
                return;
            }
            const upcoming = [];
            (data || []).forEach(row => {
                schedule.dateColumns.forEach(column => {
                    const assignedNames = Array.isArray(column.member) ? column.member : [column.member];
                    const isAssignedToUser = assignedNames.some(memberColumn =>
                        _normalizeDutyName(row[memberColumn]) === loginName
                    );
                    if (!isAssignedToUser) return;
                    const date = _parseDutyScheduleDate(row[column.date]);
                    if (!date) return;
                    const isoDate = _dateToLocalIso(date);
                    if (isoDate >= today) upcoming.push(date);
                });
            });
            upcoming.sort((a, b) => a - b);
            const dateLabel = upcoming.length
                ? upcoming[0].toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" })
                : "Kein Termin";
            const dateTitle = upcoming.length
                ? upcoming[0].toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" })
                : "Kein nächster Dienst eingetragen";
            schedule.outputs.forEach(output => {
                output.textContent = dateLabel;
                output.title = dateTitle;
            });
        } catch (error) {
            console.error(`Nächste Dienste aus ${schedule.table} konnten nicht geladen werden:`, error);
            schedule.outputs.forEach(output => { output.textContent = "Nicht verfügbar"; });
            errors.push(`${schedule.table}: ${error.message || error}`);
        } finally {
            clearTimeout(timeoutId);
        }
    }));

    if (errors.length) {
        _toast(`Nächste Dienste konnten nicht vollständig geladen werden. Prüfe Tabellen-/SELECT-Berechtigungen. ${errors.join("; ")}`, "error");
    }
}

async function _submitDutyAttendance(user) {
    const date = document.getElementById("_duty_check_date").value;
    const service = document.getElementById("_duty_check_type").value;
    const comment = document.getElementById("_duty_check_comment").value.trim();
    const button = document.getElementById("_submit_duty_check");
    const modal = document.getElementById("_duty_check_modal");
    if (!date || !["Standaufsicht", "Wirtschaftsdienst"].includes(service)) {
        _toast("Bitte Datum und Dienstart auswählen.", "error");
        return;
    }
    const today = _dateToLocalIso(new Date());
    if (date > today) {
        _toast("Eine Dienst-Rückmeldung ist nur am selben Tag oder als Nachmeldung für einen vergangenen Dienst möglich.", "error");
        return;
    }
    const selectedWeekday = new Date(`${date}T00:00:00`).getDay();
    if (selectedWeekday !== 0 && selectedWeekday !== 5) {
        document.getElementById("_duty_check_date").value = "";
        _toast("Dienst-Rückmeldungen sind nur für Freitag und Sonntag möglich.", "error");
        return;
    }

    button.disabled = true;
    button.textContent = "Wird gespeichert …";
    const { data: existingEntries, error: checkError } = await window._c.from("Stundenauswertung")
        .select("user_id,email,dienstart")
        .eq("datum", date);
    if (checkError) {
        console.error("Vorhandene Dienst-Rückmeldungen konnten nicht geprüft werden:", checkError);
        _toast(`Dienst-Rückmeldung konnte nicht geprüft werden: ${checkError.message}`, "error");
    } else if (existingEntries?.some(entry =>
        entry.user_id === user.id ||
        String(entry.email || "").trim().toLowerCase() === String(user.email || "").trim().toLowerCase()
    )) {
        _toast(`Du hast an diesem Datum bereits einen Dienst gemeldet. Pro Person und Tag ist nur ein Dienst möglich.`, "error");
    } else if (existingEntries?.some(entry => entry.dienstart === service)) {
        _toast(`Für ${service} am ${new Date(`${date}T00:00:00`).toLocaleDateString("de-DE")} liegt bereits eine Rückmeldung vor.`, "error");
    } else {
        const isPastDuty = date < today;
        const { error } = await window._c.from("Stundenauswertung").insert([{
            user_id: user.id,
            datum: date,
            email: user.email,
            dienstart: service,
            kommentar: comment,
            status: isPastDuty ? "offen" : "bestätigt"
        }]);
        if (error) {
            console.error("Dienst-Rückmeldung konnte nicht gespeichert werden:", error);
            _toast(error.code === "23505"
                ? "Dieser Dienst ist bereits vergeben oder du hast an diesem Datum bereits einen Dienst gemeldet."
                : `Dienst-Rückmeldung konnte nicht gespeichert werden: ${error.message}`, "error");
        } else {
            _toast(isPastDuty
                ? "Nachmeldung gespeichert und zur Admin-Freigabe eingereicht."
                : "Dienst-Rückmeldung erfolgreich gespeichert.", "success");
            modal.style.display = "none";
        }
    }
    button.disabled = false;
    button.textContent = "Absenden";
}

const _dwChoices = { standaufsicht: [], wirtschaftsdienst: [] };
const _dwMonthOffsets = { standaufsicht: 0, wirtschaftsdienst: 0 };
const _dwBookedDates = { standaufsicht: {}, wirtschaftsdienst: {} };
const _dwOwnDates = { standaufsicht: {}, wirtschaftsdienst: {} };
const _dwClosedDates = {};
const _dwFlexibleRequests = { standaufsicht: 0, wirtschaftsdienst: 0 };
const _dwAvailabilityErrors = { standaufsicht: null, wirtschaftsdienst: null };
const _dwPaySelected = { standaufsicht: false, wirtschaftsdienst: false };
let _dwNoStandAuthorization = false;

function _dateToLocalIso(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

function _enableDatePickerOnField(input) {
    if (typeof input.showPicker !== "function") return;
    input.addEventListener("click", () => {
        try {
            input.showPicker();
        } catch (error) {
            if (error.name !== "InvalidStateError") throw error;
        }
    });
}

function _initDutyWishes(user) {
    const services = [
        { key: "standaufsicht", prefix: "_dw_sa", label: "Standaufsicht" },
        { key: "wirtschaftsdienst", prefix: "_dw_wd", label: "Wirtschaftsdienst" }
    ];

    services.forEach(service => {
        const initialCount = Number(document.getElementById(`${service.prefix}_count`).value);
        document.getElementById(`${service.prefix}_any`).disabled = initialCount === 0;
        document.getElementById(`${service.prefix}_calendar_wrap`).style.display = initialCount === 0 ? "none" : "block";
        document.getElementById(`${service.prefix}_count`).onchange = () => {
            const maxChoices = Number(document.getElementById(`${service.prefix}_count`).value);
            _dwChoices[service.key] = _dwChoices[service.key].slice(0, maxChoices);
            if (maxChoices === 0) {
                document.getElementById(`${service.prefix}_any`).checked = false;
                document.getElementById(`${service.prefix}_any`).disabled = true;
                document.getElementById(`${service.prefix}_calendar_wrap`).style.display = "none";
            } else {
                document.getElementById(`${service.prefix}_any`).disabled = false;
                document.getElementById(`${service.prefix}_calendar_wrap`).style.display =
                    document.getElementById(`${service.prefix}_any`).checked ? "none" : "block";
            }
            _renderDutyCalendar(service);
        };
        document.getElementById(`${service.prefix}_any`).onchange = event => {
            if (event.target.checked) _dwChoices[service.key] = [];
            document.getElementById(`${service.prefix}_calendar_wrap`).style.display =
                event.target.checked || Number(document.getElementById(`${service.prefix}_count`).value) === 0 ? "none" : "block";
            _renderDutyCalendar(service);
        };
        document.getElementById(`${service.prefix}_pay`).onclick = () => {
            _dwPaySelected[service.key] = !_dwPaySelected[service.key];
            const isPaying = _dwPaySelected[service.key];
            const count = document.getElementById(`${service.prefix}_count`);
            const dateIsFlexible = document.getElementById(`${service.prefix}_any`);
            count.disabled = isPaying;
            document.getElementById(`${service.prefix}_pay`).setAttribute("aria-pressed", String(isPaying));
            if (service.key === "standaufsicht" && isPaying) {
                _dwNoStandAuthorization = false;
                document.getElementById("_dw_sa_no_qualification").setAttribute("aria-pressed", "false");
            }
            if (isPaying) {
                dateIsFlexible.checked = false;
                _dwChoices[service.key] = [];
            }
            dateIsFlexible.disabled = isPaying || Number(count.value) === 0;
            document.getElementById(`${service.prefix}_calendar_wrap`).style.display =
                isPaying || Number(count.value) === 0 || dateIsFlexible.checked ? "none" : "block";
            _renderDutyCalendar(service);
        };
        _renderDutyCalendar(service);
    });

    document.getElementById("_dw_sa_no_qualification").onclick = () => {
        _dwNoStandAuthorization = !_dwNoStandAuthorization;
        const count = document.getElementById("_dw_sa_count");
        const dateIsFlexible = document.getElementById("_dw_sa_any");
        document.getElementById("_dw_sa_no_qualification")
            .setAttribute("aria-pressed", String(_dwNoStandAuthorization));
        if (_dwNoStandAuthorization) {
            _dwPaySelected.standaufsicht = false;
            document.getElementById("_dw_sa_pay").setAttribute("aria-pressed", "false");
            dateIsFlexible.checked = false;
            _dwChoices.standaufsicht = [];
        }
        count.disabled = _dwNoStandAuthorization || _dwPaySelected.standaufsicht;
        dateIsFlexible.disabled = _dwNoStandAuthorization || _dwPaySelected.standaufsicht || Number(count.value) === 0;
        document.getElementById("_dw_sa_calendar_wrap").style.display =
            _dwNoStandAuthorization || _dwPaySelected.standaufsicht || dateIsFlexible.checked || Number(count.value) === 0
                ? "none"
                : "block";
        _renderDutyCalendar(services[0]);
    };

    _loadDutyAvailability(services, user.id);
    document.getElementById("_dw_submit").onclick = () => _submitDutyWishes(user, services);
}

async function _loadDutyAvailability(services, currentUserId) {
    services.forEach(service => {
        _dwBookedDates[service.key] = {};
        _dwOwnDates[service.key] = {};
        _dwFlexibleRequests[service.key] = 0;
        _dwAvailabilityErrors[service.key] = null;
    });
    Object.keys(_dwClosedDates).forEach(date => delete _dwClosedDates[date]);

    const { data, error } = await window._c.from("Dienstwünsche")
        .select("user_id,datum,dienstart,datum_egal,anzahl,kommentar");
    if (error) {
        console.error("Dienstwünsche und Schließtage konnten nicht geladen werden:", error);
        services.forEach(service => {
            _dwAvailabilityErrors[service.key] = error.message;
        });
        services.forEach(_renderDutyCalendar);
        _toast(`Belegte Diensttermine konnten nicht geladen werden. Prüfe RLS/SELECT-Berechtigungen und Data-API-Freigabe. ${error.message}`, "error");
        return false;
    }

    (data || []).forEach(row => {
        const dates = (row.datum || "").split(",").map(date => date.trim())
            .filter(date => /^2027-\d{2}-\d{2}$/.test(date));
        if ((row.kommentar || "").trim().toLowerCase() === "geschlossen") {
            dates.forEach(date => {
                const closedDate = new Date(`${date}T00:00:00`);
                if (Number.isNaN(closedDate.getTime())) return;
                const weekday = closedDate.getDay();
                if (weekday === 6) closedDate.setDate(closedDate.getDate() - 1);
                else if (weekday === 0) closedDate.setDate(closedDate.getDate() - 2);
                else if (weekday !== 5) return;
                _dwClosedDates[_dateToLocalIso(closedDate)] = true;
            });
            return;
        }

        const service = services.find(item => item.label === row.dienstart);
        if (!service) return;
        const isOwnRequest = row.user_id === currentUserId;
        if (row.datum_egal && !isOwnRequest) {
            _dwFlexibleRequests[service.key] += Number(row.anzahl) || 1;
        }
        dates.forEach(date => {
            if (isOwnRequest) {
                _dwOwnDates[service.key][date] = true;
            } else {
                _dwBookedDates[service.key][date] = (_dwBookedDates[service.key][date] || 0) + 1;
            }
        });
    });

    services.forEach(service => {
        _dwChoices[service.key] = _dwChoices[service.key].filter(date => !_dwClosedDates[date]);
    });
    services.forEach(_renderDutyCalendar);
    return true;
}

function _renderDutyCalendar(service) {
    const prefix = service.prefix;
    const calendar = document.getElementById(`${prefix}_calendar`);
    const offset = _dwMonthOffsets[service.key];
    const monthDate = new Date(2027, offset, 1);
    const year = monthDate.getFullYear();
    const month = monthDate.getMonth();
    const firstWeekday = (monthDate.getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const selected = _dwChoices[service.key];
    const maxChoices = Number(document.getElementById(`${prefix}_count`).value);
    const weekdays = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
    let cells = weekdays.map(day => `<span style="font-size:0.72em;color:#666;font-weight:bold;text-align:center;padding:4px 0;">${day}</span>`).join("");

    for (let blank = 0; blank < firstWeekday; blank++) cells += `<span></span>`;
    for (let day = 1; day <= daysInMonth; day++) {
        const date = new Date(year, month, day);
        const isoDate = _dateToLocalIso(date);
        if (date.getDay() === 5) {
            const sunday = new Date(date);
            sunday.setDate(sunday.getDate() + 2);
            if (sunday.getFullYear() !== 2027) {
                cells += `<span title="Der Sonntag dieses Dienstwochenendes liegt außerhalb von 2027." style="min-height:38px;display:flex;flex-direction:column;justify-content:center;align-items:center;color:#aaa;font-size:0.85em;">${day}<small style="font-size:0.62em;">Fr/So*</small></span>`;
                continue;
            }
            const selectedWeekend = selected.includes(isoDate);
            const bookedCount = _dwBookedDates[service.key][isoDate] || 0;
            const ownRequest = _dwOwnDates[service.key][isoDate];
            const isClosed = Boolean(_dwClosedDates[isoDate]);
            const unavailable = Boolean(_dwAvailabilityErrors[service.key]) || bookedCount > 0 || isClosed;
            const disabled = isClosed || (unavailable && !selectedWeekend) || maxChoices === 0;
            cells += `<button type="button" data-weekend="${isoDate}" ${disabled ? "disabled" : ""}
                title="${isClosed ? "Geschlossen – für dieses Wochenende kann kein Dienst gebucht werden" : (bookedCount ? `${bookedCount} Dienstwunsch${bookedCount === 1 ? "" : "wünsche"} bereits für diesen Freitag eingetragen` : (ownRequest ? "Dein bereits eingetragener Wunsch – anklicken, um ihn auszuwählen" : `Freitag ${date.toLocaleDateString('de-DE')} und Sonntag ${sunday.toLocaleDateString('de-DE')} auswählen`))}"
                style="min-height:38px;border:1px solid ${isClosed ? "#777" : (bookedCount ? "#c0392b" : (selectedWeekend || ownRequest ? "var(--primary)" : "var(--border)"))};border-radius:6px;background:${isClosed ? "#e0e0e0" : (bookedCount ? "#fbe9e7" : (selectedWeekend ? "var(--primary)" : (ownRequest ? "#e5f1e9" : "#fff")))};color:${isClosed ? "#555" : (bookedCount ? "#c0392b" : (selectedWeekend ? "#fff" : "var(--text)"))};font-weight:bold;cursor:${disabled ? "not-allowed" : "pointer"};opacity:${disabled && !selectedWeekend ? "0.7" : "1"};">
                ${day}<small style="display:block;font-size:0.62em;">${isClosed ? "Geschlossen" : (bookedCount ? `${bookedCount} belegt` : (selectedWeekend ? "Gewählt" : (ownRequest ? "Dein Wunsch" : "Fr/So")))}</small></button>`;
        } else if (date.getDay() === 0) {
            const saturday = new Date(date);
            saturday.setDate(saturday.getDate() - 2);
            const fridayIso = _dateToLocalIso(saturday);
            const isSelectedWeekend = selected.includes(fridayIso);
            const bookedCount = _dwBookedDates[service.key][fridayIso] || 0;
            const isClosed = Boolean(_dwClosedDates[fridayIso]);
            cells += `<span title="${isClosed ? "Geschlossen – für dieses Wochenende kann kein Dienst gebucht werden" : ""}" style="min-height:38px;display:flex;flex-direction:column;justify-content:center;align-items:center;border-radius:6px;background:${isClosed ? "#e0e0e0" : (bookedCount ? "#fbe9e7" : (isSelectedWeekend ? "#e5f1e9" : "transparent"))};color:${isClosed ? "#555" : (bookedCount ? "#c0392b" : "#777")};font-size:0.85em;">${day}<small style="font-size:0.62em;">${isClosed ? "Geschlossen" : "So"}</small></span>`;
        } else {
            cells += `<span style="min-height:38px;display:flex;align-items:center;justify-content:center;color:#aaa;font-size:0.85em;">${day}</span>`;
        }
    }

    const monthLabel = monthDate.toLocaleDateString("de-DE", { month: "long", year: "numeric" });
    const selectedText = selected.length ? selected.map(iso => {
        const friday = new Date(`${iso}T00:00:00`);
        const sunday = new Date(friday);
        sunday.setDate(sunday.getDate() + 2);
        return `${friday.toLocaleDateString("de-DE")} / ${sunday.toLocaleDateString("de-DE")}`;
    }).join(", ") : "Noch kein Wochenende ausgewählt.";
    const bookedText = Object.keys(_dwBookedDates[service.key]).sort().map(date => {
        const friday = new Date(`${date}T00:00:00`);
        const sunday = new Date(friday);
        sunday.setDate(sunday.getDate() + 2);
        return `${friday.toLocaleDateString("de-DE")} / ${sunday.toLocaleDateString("de-DE")} (${_dwBookedDates[service.key][date]})`;
    });
    calendar.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
            <button type="button" data-month-change="-1" ${offset === 0 ? "disabled" : ""} aria-label="Vorheriger Monat" style="border:1px solid var(--border);border-radius:6px;background:#fff;padding:6px 12px;cursor:pointer;">‹</button>
            <strong style="text-transform:capitalize;">${monthLabel}</strong>
            <button type="button" data-month-change="1" ${offset === 11 ? "disabled" : ""} aria-label="Nächster Monat" style="border:1px solid var(--border);border-radius:6px;background:#fff;padding:6px 12px;cursor:pointer;">›</button>
        </div>
        <div style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;">${cells}</div>
        <small style="display:block;text-align:left;color:#666;margin-top:8px;">Gewählt (${selected.length}/${maxChoices}): ${selectedText}</small>
        <small style="display:block;text-align:left;color:#666;margin-top:6px;">Bereits eingetragene Wünsche: ${bookedText.length ? bookedText.join(", ") : "Keine datumsgebundenen Wünsche."}${_dwFlexibleRequests[service.key] ? ` Zusätzlich ${_dwFlexibleRequests[service.key]} Wunsch(e) ohne festes Datum.` : ""}</small>
        ${_dwAvailabilityErrors[service.key] ? `<small style="display:block;color:var(--danger);text-align:left;margin-top:6px;">Belegungen nicht verfügbar – Auswahl derzeit gesperrt.</small>` : ""}
    `;
    calendar.querySelectorAll("[data-month-change]").forEach(button => {
        button.onclick = () => {
            _dwMonthOffsets[service.key] += Number(button.dataset.monthChange);
            _renderDutyCalendar(service);
        };
    });
    calendar.querySelectorAll("[data-weekend]").forEach(button => {
        button.onclick = () => {
            const isoDate = button.dataset.weekend;
            const current = _dwChoices[service.key];
            if (current.includes(isoDate)) {
                _dwChoices[service.key] = current.filter(date => date !== isoDate);
            } else if (_dwClosedDates[isoDate]) {
                _toast("Dieses Wochenende ist geschlossen und kann nicht gebucht werden.", "error");
                return;
            } else if (_dwBookedDates[service.key][isoDate]) {
                return;
            } else if (_dwChoices[service.key === "standaufsicht" ? "wirtschaftsdienst" : "standaufsicht"].includes(isoDate)) {
                _toast("Dieses Wochenende ist bereits für die andere Dienstart ausgewählt.", "error");
                return;
            } else if (current.length >= Number(document.getElementById(`${service.prefix}_count`).value)) {
                _dwChoices[service.key] = [...current.slice(0, -1), isoDate].sort();
            } else {
                _dwChoices[service.key] = [...current, isoDate].sort();
            }
            _renderDutyCalendar(service);
        };
    });
}

async function _submitDutyWishes(user, services) {
    const button = document.getElementById("_dw_submit");
    if (!await _loadDutyAvailability(services, user.id)) return;
    const rows = [];
    for (const service of services) {
        const prefix = service.prefix;
        const isPaying = _dwPaySelected[service.key];
        const hasNoStandAuthorization = service.key === "standaufsicht" && _dwNoStandAuthorization;
        const count = isPaying || hasNoStandAuthorization ? 0 : Number(document.getElementById(`${prefix}_count`).value);
        const dateIsFlexible = count > 0 && document.getElementById(`${prefix}_any`).checked;
        const dates = _dwChoices[service.key];
        if (count > 0 && !dateIsFlexible && dates.length !== count) {
            _toast(`Bitte wähle für ${service.label} genau ${count} Wochenende(n) aus oder markiere „Datum ist egal“.`, "error");
            return;
        }
        if (dates.some(date => _dwBookedDates[service.key][date])) {
            _toast(`Für ${service.label} wurde inzwischen bereits ein gewünschtes Wochenende eingetragen. Bitte wähle einen anderen Freitag.`, "error");
            return;
        }
        if (dates.some(date => _dwClosedDates[date])) {
            _toast(`Für ${service.label} ist ein geschlossenes Wochenende ausgewählt. Bitte wähle einen anderen Freitag.`, "error");
            return;
        }
        const note = document.getElementById(`${prefix}_note`).value.trim();
        const comment = [
            isPaying ? "Kein Dienst, ich bezahle" : "",
            hasNoStandAuthorization ? "Ich habe keine Standaufsichtsberechtigung" : "",
            note
        ].filter(Boolean).join(" – ");
        rows.push({
            user_id: user.id,
            email: user.email,
            dienstart: service.label,
            datum: dateIsFlexible || count === 0 ? "" : dates.join(", "),
            datum_egal: dateIsFlexible,
            anzahl: count,
            kommentar: comment
        });
    }

    const standaufsichtDates = new Set(_dwChoices.standaufsicht);
    if (_dwChoices.wirtschaftsdienst.some(date => standaufsichtDates.has(date))) {
        _toast("Dasselbe Wochenende kann nicht für Standaufsicht und Wirtschaftsdienst ausgewählt werden.", "error");
        return;
    }

    const { data: existingWishes, error: existingError } = await window._c.from("Dienstwünsche")
        .select("id,dienstart")
        .eq("user_id", user.id);
    if (existingError) {
        console.error("Vorhandene Dienstwünsche konnten nicht geprüft werden:", existingError);
        _toast(`Vorhandene Dienstwünsche konnten nicht geprüft werden: ${existingError.message}`, "error");
        return;
    }
    if (existingWishes && existingWishes.length > 0) {
        const replace = confirm(`Für dich sind bereits ${existingWishes.length} Dienstwunsch-Einträge vorhanden. Sollen diese durch die neuen Wünsche ersetzt werden?`);
        if (!replace) return;
    }

    button.disabled = true;
    button.textContent = "Wird abgeschickt...";
    const { error } = await window._c.from("Dienstwünsche").insert(rows);
    if (error) {
        button.disabled = false;
        button.textContent = "Dienstwünsche abschicken";
        console.error("Dienstwünsche konnten nicht gespeichert werden:", error);
        _toast(`Fehler beim Abschicken der Dienstwünsche: ${error.message}`, "error");
        return;
    }
    if (existingWishes && existingWishes.length > 0) {
        const { error: deleteError } = await window._c.from("Dienstwünsche")
            .delete()
            .in("id", existingWishes.map(wish => wish.id));
        if (deleteError) {
            button.disabled = false;
            button.textContent = "Dienstwünsche abschicken";
            console.error("Neue Dienstwünsche wurden gespeichert, alte Einträge konnten aber nicht entfernt werden:", deleteError);
            _toast(`Neue Wünsche sind gespeichert, aber alte Einträge konnten nicht ersetzt werden: ${deleteError.message}`, "error");
            return;
        }
    }
    button.disabled = false;
    button.textContent = "Dienstwünsche abschicken";

    services.forEach(service => {
        _dwChoices[service.key] = [];
        document.getElementById(`${service.prefix}_count`).value = "1";
        _dwPaySelected[service.key] = false;
        document.getElementById(`${service.prefix}_count`).disabled = false;
        document.getElementById(`${service.prefix}_any`).disabled = false;
        document.getElementById(`${service.prefix}_pay`).setAttribute("aria-pressed", "false");
        document.getElementById(`${service.prefix}_any`).checked = false;
        document.getElementById(`${service.prefix}_calendar_wrap`).style.display = "block";
        document.getElementById(`${service.prefix}_note`).value = "";
        _renderDutyCalendar(service);
    });
    _dwNoStandAuthorization = false;
    document.getElementById("_dw_sa_no_qualification").setAttribute("aria-pressed", "false");
    const success = document.getElementById("_dw_success");
    success.style.display = "block";
    setTimeout(() => { success.style.display = "none"; }, 5000);
    _toast("Dienstwünsche erfolgreich abgeschickt!", "success");
}

// === TIMER LOGIK FÜR 3 MINUTEN (ROBUST AUCH BEI TAB-WECHSEL) ===
let inactivityTimerInterval;
let endTime;

function _startInactivityTimer() {
    const displays = document.querySelectorAll("._timer_display");
    const duration = 180; // 3 Minuten in Sekunden
    
    const resetTimer = () => {
        endTime = Date.now() + (duration * 1000);
        displays.forEach(d => d.textContent = "3:00");
    };

    ['mousedown', 'keypress', 'touchstart', 'scroll'].forEach(e => window.addEventListener(e, resetTimer));
    
    resetTimer();

    if (inactivityTimerInterval) clearInterval(inactivityTimerInterval);
    
    inactivityTimerInterval = setInterval(async () => {
        const timeLeft = Math.round((endTime - Date.now()) / 1000);
        
        if (timeLeft <= 0) {
            clearInterval(inactivityTimerInterval);
            displays.forEach(d => d.textContent = "0:00");
            await window._c.auth.signOut();
            location.reload();
        } else {
            const mins = Math.floor(timeLeft / 60);
            const secs = timeLeft % 60;
            const timeStr = `${mins}:${secs.toString().padStart(2, '0')}`;
            displays.forEach(d => d.textContent = timeStr);
        }
    }, 1000);
}
// ================================================================

function _initAutoAufsicht() {
    document.getElementById("_d").addEventListener("change", async (e) => {
        const val = e.target.value;
        const auInput = document.getElementById("_au");
        if (!val) return;

        const d = new Date(val);
        const day = d.getDay();

        if (day !== 0 && day !== 5) {
            auInput.value = "Mannschaftstraining";
            return;
        }

        const [yyyy, mm, dd] = val.split('-');
        const dbDateStr = `${parseInt(dd, 10)}/${parseInt(mm, 10)}/${yyyy}`;
        
        auInput.value = "Suche Aufsicht...";

        if (day === 5) {
            const { data } = await window._c.from("Standaufsichten").select('*').eq("Freitag", dbDateStr).maybeSingle();
            auInput.value = (data && data["aufsicht 1"]) ? data["aufsicht 1"] : "Keine eingetragen";
        } else if (day === 0) {
            const { data } = await window._c.from("Standaufsichten").select('*').eq("Sonntag", dbDateStr).maybeSingle();
            auInput.value = (data && data["aufsicht 2"]) ? data["aufsicht 2"] : "Keine eingetragen";
        }
    });
}

async function _saveWaffe(u) {
    if (String(u.email || "").trim().toLowerCase() === "gast@ssv.de") return;
    const btn = document.getElementById("_save_w_btn");
    const w = document.getElementById("_new_w").value.trim();
    const k = document.getElementById("_new_k").value.trim();
    
    if (!w || !k) return _toast("Bitte Waffe UND Kaliber eingeben!", "error");
    
    btn.disabled = true;
    btn.innerHTML = `<span class="_spinner"></span> Speichert...`;
    
    const { error } = await window._c.from("waffenspeicher").insert([{
        user_id: u.id,
        email: u.email,
        waffe: w,
        kaliber: k
    }]);
    
    btn.disabled = false;
    btn.innerHTML = "Waffe speichern";
    
    if (error) {
        _toast("Fehler beim Speichern der Waffe.", "error");
    } else {
        _toast("Waffe erfolgreich gespeichert!", "success");
        document.getElementById("_new_w").value = "";
        document.getElementById("_new_k").value = "";
        _loadWaffen(u);
    }
}

async function _loadWaffen(u) {
    const { data: waffen } = await window._c.from("waffenspeicher").select("*").eq('user_id', u.id);
    const currentYear = new Date().getFullYear();
    const startOfYear = `${currentYear}-01-01`;
    const { data: entries } = await window._c.from("entries")
        .select("waffe")
        .eq('user_id', u.id)
        .gte('datum', startOfYear);
        
    const list = document.getElementById("_waffen_list");
    const dl = document.getElementById("_dl_w");
    
    list.innerHTML = "";
    dl.innerHTML = "";
    
    if (waffen && waffen.length > 0) {
        waffen.forEach(w => {
            const comboName = `${w.waffe} / ${w.kaliber}`;
            let usageCount = 0;
            if (entries) {
                usageCount = entries.filter(e => e.waffe === comboName || e.waffe === w.waffe || e.waffe.includes(w.waffe)).length;
            }
            
            const li = document.createElement("li");
            li.style.cssText = "background: var(--gray-light); border: 1px solid var(--border); border-radius: 6px; margin: 6px 0; padding: 10px 12px; display: flex; justify-content: space-between; align-items: center;";
            const safeName = w.waffe.replace(/'/g, "\\'");
            
            li.innerHTML = `
                <div style="flex: 1;">
                    <strong style="color: var(--text);">${w.waffe}</strong><br>
                    <small style="color: #666;">Kaliber: ${w.kaliber}</small>
                </div>
                <div style="display: flex; align-items: center; gap: 10px;">
                    <div style="background: var(--primary); color: white; border-radius: 5px; padding: 5px 12px; font-weight: bold; font-size: 0.9em;">
                        ${usageCount}x
                    </div>
                    <button class="_btn_icon_delete" onclick="window._showDeleteModal('${w.id}', 'waffe', '${safeName}')" title="Waffe löschen">🗑️</button>
                </div>
            `;
            list.appendChild(li);
            
            const opt = document.createElement("option");
            opt.value = comboName;
            dl.appendChild(opt);
        });
    } else {
        list.innerHTML = `<li style="text-align:center;color:#777;padding:10px;">Noch keine Waffen hinterlegt.</li>`;
    }
}

window._deleteData = { id: null, type: null };

window._showDeleteModal = function(id, type, name) {
    window._deleteData = { id, type };
    const isWeapon = type === 'waffe';
    const isRequest = type === 'request_entry_deletion';
    const isDeletionRequestRejection = type === 'reject_entry_deletion';
    const isRejection = type === 'reject_entry';
    const isDutyAttendanceRejection = type === 'reject_duty_attendance';
    const title = isDutyAttendanceRejection ? 'Dienst-Rückmeldung ablehnen?' : (isDeletionRequestRejection ? 'Eintrag behalten?' : (isRejection ? 'Eintrag ablehnen?' : (isWeapon ? 'Waffe löschen?' : (isRequest ? 'Löschung beantragen?' : 'Eintrag löschen?'))));
    const text = isDutyAttendanceRejection
        ? `Möchtest du die Dienst-Rückmeldung ${name} ablehnen?`
        : (isRejection
        ? `Möchtest du ${name} ablehnen? Das Mitglied sieht anschließend die Meldung „Eintrag abgelehnt“ bei seinen Einträgen.`
        : (isDeletionRequestRejection
        ? `Möchtest du den Löschantrag für <strong>${name}</strong> ablehnen? Der freigegebene Eintrag bleibt dauerhaft erhalten.`
        : (isRequest
        ? `Möchtest du die Löschung von <strong>${name}</strong> bei einem Administrator beantragen?`
            : (isWeapon ? `Möchtest du die Waffe <strong>${name}</strong> wirklich löschen?` : `Möchtest du <strong>${name}</strong> wirklich löschen?`))));
    document.getElementById("_delete_modal_title").textContent = title;
    document.getElementById("_delete_modal_text").innerHTML = text;
    document.getElementById("_btn_confirm_delete").textContent = isDeletionRequestRejection ? "Eintrag behalten" : (isRejection || isDutyAttendanceRejection ? "Ablehnen" : (isRequest ? "Beantragen" : "Löschen"));
    document.getElementById("_delete_modal").style.display = "flex";
};

window._hideDeleteModal = function() {
    window._deleteData = { id: null, type: null };
    document.getElementById("_delete_modal").style.display = "none";
};

window._confirmDeleteAction = async function() {
    if (!window._deleteData.id) return;
    const { id, type } = window._deleteData;
    const btn = document.getElementById("_btn_confirm_delete");
    const isRejection = type === "reject_entry";
    const isDeletionRequestRejection = type === "reject_entry_deletion";
    const isDutyAttendanceRejection = type === "reject_duty_attendance";
    btn.disabled = true;
    btn.innerHTML = `<span class="_spinner" style="border-top-color:#fff;"></span>`;
    let error;
    if (isDutyAttendanceRejection) {
        const result = await window._c.from('Stundenauswertung').update({ status: 'abgelehnt' })
            .eq('id', id).eq('status', 'offen').select('id');
        error = result.error || (result.data.length ? null : new Error("Dienst-Rückmeldung ist nicht mehr offen."));
    } else if (isRejection) {
        const result = await window._c.from('entries').update({ status: 'abgelehnt' })
            .eq('id', id).eq('status', 'offen').select('id');
        error = result.error || (result.data.length ? null : new Error("Eintrag ist nicht mehr offen."));
    } else if (isDeletionRequestRejection) {
        const result = await window._c.from('entries').update({ status: 'bestätigt' })
            .eq('id', id).eq('status', 'loeschung_beantragt').select('id');
        error = result.error || (result.data.length ? null : new Error("Der Löschantrag ist nicht mehr offen."));
    } else if (type === 'request_entry_deletion') {
        error = new Error("Freigegebene Einträge können nicht gelöscht werden.");
    } else if (type === 'approve_entry_deletion') {
        error = new Error("Freigegebene Einträge können nicht gelöscht werden.");
    } else if (type === 'entry') {
        const result = await window._c.from('entries').delete().eq("id", id)
            .in('status', ['offen', 'abgelehnt']).select('id');
        error = result.error || (result.data.length ? null : new Error("Der Eintrag kann mit diesem Status nicht gelöscht werden."));
    } else if (type === 'waffe') {
        const result = await window._c.from('waffenspeicher').delete().eq("id", id).select('id');
        error = result.error || (result.data.length ? null : new Error("Der Eintrag kann mit diesem Status nicht gelöscht werden."));
    } else {
        error = new Error("Ungültige Löschaktion.");
    }
    btn.disabled = false;
    btn.textContent = isDeletionRequestRejection ? "Eintrag behalten" : (isRejection || isDutyAttendanceRejection ? "Ablehnen" : (type === "request_entry_deletion" ? "Beantragen" : "Löschen"));
    window._hideDeleteModal();
    if (error) {
        if (isRejection || isDeletionRequestRejection || isDutyAttendanceRejection) {
            const errorMessage = isDutyAttendanceRejection
                ? "Dienst-Rückmeldung konnte nicht abgelehnt werden"
                : "Eintragsstatus konnte nicht geändert werden";
            console.error(`${errorMessage}:`, error);
            _toast(`${errorMessage}: ${error.message}`, "error");
        } else {
            _toast(type === 'request_entry_deletion' || type === 'approve_entry_deletion' ? "Freigegebene Einträge können nicht gelöscht werden." : "Fehler beim Löschen.", "error");
        }
    } else {
        _toast(isDutyAttendanceRejection
            ? "Dienst-Rückmeldung abgelehnt."
            : (isDeletionRequestRejection ? "Löschantrag abgelehnt. Der freigegebene Eintrag bleibt erhalten." : (isRejection ? "Eintrag abgelehnt. Das Mitglied sieht die Meldung in seinen Einträgen." : "Erfolgreich gelöscht!")), "success");
        const { data: { user } } = await window._c.auth.getUser();
        if (type === 'waffe') {
            _loadWaffen(user);
        } else {
            _loadUserEntries(user);
            if (document.getElementById("_na").style.display !== "none") _refreshOpenRequests();
        }
    }
};

function _toast(message, type = 'info') {
    const box = document.createElement("div");
    box.className = `_toast _toast_${type}`;
    box.textContent = message;
    document.body.appendChild(box);
    setTimeout(() => box.classList.add("_toast_show"), 50);
    setTimeout(() => {
        box.classList.remove("_toast_show");
        setTimeout(() => box.remove(), 400);
    }, 3500);
}

function _updateDatalists() {
    const auHist = JSON.parse(localStorage.getItem("_hist_au") || "[]");
    const inAu = document.getElementById("_au");
    if (inAu) {
        inAu.setAttribute("autocomplete", "off");
        inAu.setAttribute("list", "_dl_au");
        let dlAu = document.getElementById("_dl_au") || document.createElement("datalist");
        dlAu.id = "_dl_au";
        dlAu.innerHTML = auHist.map(x => `<option value="${x}"></option>`).join('');
        if (!dlAu.parentNode) document.body.appendChild(dlAu);
    }
}

async function _saveEntry() {
    if (window._isLimited('save')) return;
    const btn = document.getElementById("_sb");
    const originalText = btn.innerHTML;
    const f = {
        d: document.getElementById("_d"),
        s: document.getElementById("_s"),
        ty: document.getElementById("_ty"),
        di: document.getElementById("_di"),
        w: document.getElementById("_w"),
        au: document.getElementById("_au"),
        g: document.getElementById("_g"),
        b: document.getElementById("_be")
    };
    
    if (!f.d.value || !f.s.value || !f.ty.value || !f.w.value || !f.au.value) return _toast("Pflichtfelder fehlen!", "error");
    if (f.g.required && !f.g.value.trim()) return _toast("Name Gastschütze ist für dieses Konto ein Pflichtfeld!", "error");
    
    const inputDate = new Date(f.d.value);
    const dayOfWeek = inputDate.getDay(); 
    if (dayOfWeek !== 0 && dayOfWeek !== 3 && dayOfWeek !== 5) {
        if (!f.b.value.trim()) return _toast("Für abweichende Tage (außer Mi, Fr, So) MUSS eine Bemerkung eingetragen werden!", "error");
    }
    const today = new Date();
    today.setHours(23, 59, 59, 999);
    const twelveMonthsAgo = new Date();
    twelveMonthsAgo.setMonth(twelveMonthsAgo.getMonth() - 12);
    if (inputDate > today) return _toast("Fehler: Datum darf nicht in der Zukunft liegen.", "error");
    if (inputDate < twelveMonthsAgo) return _toast("Fehler: Eintrag darf nicht älter als 12 Monate sein.", "error");
    
    btn.disabled = true;
    btn.innerHTML = `<span class="_spinner"></span> Speichert...`;
    const { data: { user } } = await window._c.auth.getUser();
    const { error } = await window._c.from("entries").insert([{
        user_id: user.id,
        datum: f.d.value,
        gastschuetze: f.g.value.trim(),
        schiessstand: f.s.value,
        typ: f.ty.value,
        disziplin: f.di.value.trim(),
        waffe: f.w.value.trim(),
        aufsicht: f.au.value.trim(),
        bemerkung: f.b.value.trim(),
        status: 'offen'
    }]);
    btn.disabled = false;
    btn.innerHTML = originalText;
    if (error) {
        _toast("Fehler beim Speichern.", "error");
    } else {
        _toast("Erfolgreich gespeichert!", "success");
        const isGuestAccount = String(user.email || "").trim().toLowerCase() === "gast@ssv.de";
        if (!isGuestAccount) {
            let auHist = JSON.parse(localStorage.getItem("_hist_au") || "[]");
            if (f.au.value.trim() && !auHist.includes(f.au.value.trim())) {
                auHist.unshift(f.au.value.trim());
                localStorage.setItem("_hist_au", JSON.stringify(auHist.slice(0, 3)));
            }
            _updateDatalists();
            _loadUserEntries(user);
            _loadWaffen(user);
            if (document.getElementById("_an").style.display === "flex") _refreshOpenRequests();
        }
        Object.values(f).forEach(x => x.value = "");
    }
}

let _rejectionNoticeShown = false;

async function _loadUserEntries(u) {
    if (!u) {
        const { data: { user } } = await window._c.auth.getUser();
        u = user;
    }
    if (String(u.email || "").trim().toLowerCase() === "gast@ssv.de") return;
    
    const { data } = await window._c.from("entries").select("*").eq('user_id', u.id).order("datum", { ascending: false });
    if (!_rejectionNoticeShown && data?.some(entry => entry.status === 'abgelehnt')) {
        _toast("Eintrag abgelehnt. Details findest du unter Einträge.", "error");
        _rejectionNoticeShown = true;
    }
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    const yearEntries = data ? data.filter(e => e.datum && e.datum.startsWith(currentYear.toString())) : [];
    const monthsWithEntries = new Set();
    yearEntries.forEach(e => { if (e.datum) monthsWithEntries.add(parseInt(e.datum.split('-')[1], 10) - 1); });
    let istRegelmaessig = true;
    for (let m = 0; m <= currentMonth; m++) { if (!monthsWithEntries.has(m)) { istRegelmaessig = false; break; } }
    const targetEntries = istRegelmaessig ? 12 : 18;
    const entriesThisYear = istRegelmaessig ? monthsWithEntries.size : yearEntries.length;
    
    document.getElementById("_db_year") && (document.getElementById("_db_year").textContent = currentYear);
    document.getElementById("_db_count") && (document.getElementById("_db_count").textContent = entriesThisYear);
    document.getElementById("_db_target") && (document.getElementById("_db_target").textContent = targetEntries);
    
    const dbCircle = document.getElementById("_db_circle");
    if (dbCircle) {
        let color = "#1b7e43";
        if (entriesThisYear >= targetEntries) {
            color = "#1b7e43";
            if (!dbCircle.dataset.celebrated) { _triggerConfetti(); dbCircle.dataset.celebrated = "true"; }
        } else if (entriesThisYear >= (targetEntries / 2)) { color = "#f1c40f"; } else { color = "#e74c3c"; }
        const pct = Math.min(100, (entriesThisYear / targetEntries) * 100);
        dbCircle.style.background = `conic-gradient(${color} ${pct}%, #e0e0e0 ${pct}%)`;
        dbCircle.innerHTML = `<span>${entriesThisYear}</span>`;
        const oldBar = document.getElementById("_db_p_wrap");
        if (oldBar) oldBar.remove();
    }
    
    const l = document.getElementById("_ls");
    l.innerHTML = "";
    let hasOlderEntries = false, olderEntriesCount = 0;
    if (data) {
        data.forEach(e => {
            const i = document.createElement("li");
            const c = e.status === 'bestätigt' ? '_s1' : (e.status === 'abgelehnt' ? '_s_rejected' : '_s0');
            const statusLabel = e.status === 'loeschung_beantragt' ? 'Löschung beantragt' : (e.status === 'abgelehnt' ? 'Eintrag abgelehnt' : (e.status || 'offen'));
            let displayDate = e.datum;
            if (e.datum && e.datum.includes('-')) {
                const parts = e.datum.split('-');
                displayDate = `${parts[2]}.${parts[1]}.${parts[0]}`;
            }
            i.style.cssText = "display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 15px;";
            i.innerHTML = `
                <div style="flex: 1; text-align: left;">
                    <strong style="font-size: 1.05em;">${displayDate}</strong> <span style="color: #666;">(${e.typ || 'Training'})</span><br>
                    <small style="color: #555; display: inline-block; margin-top: 5px;">${e.disziplin} | ${e.waffe}</small>
                    ${e.status === 'abgelehnt' ? '<small style="display:block;color:#c0392b;font-weight:bold;margin-top:6px;">Eintrag abgelehnt.</small>' : ''}
                </div>
                <div style="display: flex; flex-direction: column; align-items: flex-end; gap: 8px;">
                    <span class="_sb_badge ${c}" style="position: relative; right: auto; top: auto; margin: 0;">${statusLabel}</span>
                    ${e.status === 'bestätigt' || e.status === 'loeschung_beantragt'
                        ? ''
                        : `<button class="_btn_icon_delete" onclick="window._showDeleteModal('${e.id}', 'entry', 'den Eintrag vom ${displayDate}')" title="Eintrag löschen">🗑️</button>`}
                </div>
            `;
            if (e.datum && !e.datum.startsWith(currentYear.toString())) {
                i.classList.add("_older_entry");
                i.style.display = "none";
                hasOlderEntries = true;
                olderEntriesCount++;
            }
            l.appendChild(i);
        });
        if (hasOlderEntries) {
            const toggleLi = document.createElement("li");
            toggleLi.style.cssText = "list-style: none; text-align: center; margin-top: 15px;";
            toggleLi.innerHTML = `<button id="_btn_toggle_older" class="_btn_toggle_older">▼ Ältere Einträge anzeigen (${olderEntriesCount})</button>`;
            l.appendChild(toggleLi);
            toggleLi.querySelector("#_btn_toggle_older").onclick = function() {
                const elements = l.querySelectorAll("._older_entry");
                const isHidden = elements[0].style.display === "none";
                elements.forEach(el => el.style.display = isHidden ? "flex" : "none");
                this.textContent = isHidden ? `▲ Ältere Einträge ausblenden` : `▼ Ältere Einträge anzeigen (${olderEntriesCount})`;
            };
        }
    }
}

async function _loadAdminPanel() {
    const { data } = await window._c.from('profiles').select('id,email');
    const s = document.getElementById("_ms");
    if (data) {
        s.innerHTML = '<option value="all">-- Alle Mitglieder --</option>';
        data.forEach(m => {
            let o = document.createElement("option");
            o.value = m.id;
            o.textContent = m.email;
            s.appendChild(o);
        });
    }
    _refreshOpenRequests();
}

async function _refreshOpenRequests() {
    const [
        { data: entries, error: entriesError },
        { data: dutyAttendance, error: dutyAttendanceError },
        { data: profiles, error: profilesError }
    ] = await Promise.all([
        window._c.from('entries').select('*').in('status', ['offen', 'loeschung_beantragt']).order('datum', { ascending: true }),
        window._c.from('Stundenauswertung').select('*').eq('status', 'offen').order('datum', { ascending: true }),
        window._c.from('profiles').select('id,email')
    ]);
    const errors = [entriesError, dutyAttendanceError, profilesError].filter(Boolean);
    if (errors.length) {
        console.error("Offene Freigaben konnten nicht vollständig geladen werden:", errors);
        _toast(`Offene Freigaben konnten nicht vollständig geladen werden: ${errors.map(error => error.message).join("; ")}`, "error");
    }
    const requests = [
        ...(entries || []).map(entry => ({ ...entry, _requestTable: "entries" })),
        ...(dutyAttendance || []).map(entry => ({ ...entry, _requestTable: "Stundenauswertung", _isDutyAttendance: true }))
    ].sort((a, b) => String(a.datum).localeCompare(String(b.datum)));
    const openCount = requests.length;
    let badge = document.getElementById("_admin_badge");
    const adminTab = document.getElementById("_na");
    if (adminTab) {
        if (!badge) {
            badge = document.createElement("span");
            badge.id = "_admin_badge";
            badge.style.cssText = "background-color: var(--danger); color: white; border-radius: 10px; padding: 2px 6px; font-size: 0.75rem; margin-left: 6px; font-weight: bold; display: inline-block;";
            adminTab.appendChild(badge);
        }
        badge.textContent = openCount;
        badge.style.display = openCount > 0 ? "inline-block" : "none";
    }
    const listContainer = document.getElementById("_al");
    listContainer.innerHTML = "";
    if (requests.length > 0) {
        requests.forEach(x => {
            const r = (profiles || []).find(z => z.id === x.user_id);
            const dParts = x.datum.split('-');
            const formattedDate = `${dParts[2]}.${dParts[1]}.${dParts[0]}`;
            const entryDate = new Date(x.datum);
            const day = entryDate.getDay();
            const isRegular = x._isDutyAttendance ? (day === 0 || day === 5) : (day === 0 || day === 3 || day === 5);
            const i = document.createElement("li");
            i.id = `card_${x.id}`;
            i.className = `_admin_card ${!isRegular ? '_card_exc' : ''}`;
            const isDeletionRequest = x.status === 'loeschung_beantragt';
            const header = document.createElement("div");
            header.style.cssText = "display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;";
            const dateLabel = document.createElement("span");
            dateLabel.style.cssText = "color:var(--primary);font-weight:bold;font-size:0.95em;";
            dateLabel.textContent = formattedDate;
            header.appendChild(dateLabel);
            const headerActions = document.createElement("div");
            headerActions.style.cssText = "display:flex;align-items:center;gap:6px;";
            if (isDeletionRequest || !isRegular || x._isDutyAttendance) {
                const statusLabel = document.createElement("span");
                statusLabel.style.cssText = `color:${isDeletionRequest ? "#c0392b" : "#e67e22"};font-weight:bold;font-size:0.75em;white-space:nowrap;`;
                statusLabel.textContent = isDeletionRequest ? "Löschung beantragt" : (x._isDutyAttendance ? "Nachmeldung" : "⚠️ Ausnahme");
                headerActions.appendChild(statusLabel);
            }
            if (!isDeletionRequest) {
                const rejectButton = document.createElement("button");
                rejectButton.type = "button";
                rejectButton.textContent = "Ablehnen";
                rejectButton.title = x._isDutyAttendance ? "Dienst-Rückmeldung ablehnen" : "Eintrag ablehnen";
                rejectButton.style.cssText = "padding:4px 8px;border:1px solid #c0392b;border-radius:5px;background:#fff;color:#c0392b;font-size:0.72em;font-weight:bold;cursor:pointer;white-space:nowrap;";
                rejectButton.onclick = () => window._showDeleteModal(
                    x.id,
                    x._isDutyAttendance ? "reject_duty_attendance" : "reject_entry",
                    x._isDutyAttendance ? `vom ${formattedDate}` : `den Eintrag vom ${formattedDate}`
                );
                headerActions.appendChild(rejectButton);
            }
            header.appendChild(headerActions);

            const details = document.createElement("div");
            details.className = "_card_details";
            details.style.cssText = `background:${isRegular ? "#f0f0f0" : "#faeedf"};padding:12px;border-radius:6px;`;
            const email = document.createElement("strong");
            email.style.cssText = "color:var(--text);word-break:break-all;font-size:0.95em;display:block;margin-bottom:8px;border-bottom:1px solid " +
                `${isRegular ? "#e0e0e0" : "#eedcc5"};padding-bottom:6px;`;
            email.textContent = r ? r.email : "Unbekannt";
            details.appendChild(email);

            const appendField = (label, value, lineBreak = true) => {
                const fieldLabel = document.createElement("strong");
                fieldLabel.textContent = `${label}:`;
                details.append(fieldLabel, document.createTextNode(` ${value ?? ""}`));
                if (lineBreak) details.appendChild(document.createElement("br"));
            };
            if (x._isDutyAttendance) {
                appendField("Dienstart", x.dienstart);
                if (x.kommentar) appendField("Kommentar", x.kommentar, false);
            } else {
                if (x.gastschuetze) appendField("Gast", x.gastschuetze);
                appendField("Kategorie", x.typ || "Training");
                appendField("Stand", x.schiessstand, false);
                details.appendChild(document.createTextNode(" | "));
                appendField("Disziplin", x.disziplin);
                appendField("Waffe", x.waffe);
                appendField("Aufsicht", x.aufsicht, !x.bemerkung);
            }
            if (!x._isDutyAttendance && x.bemerkung) {
                details.appendChild(document.createElement("br"));
                const noteLabel = document.createElement("strong");
                noteLabel.style.color = "#c0392b";
                noteLabel.textContent = "Bemerkung:";
                const note = document.createElement("span");
                note.style.cssText = "font-style:italic;color:#333;";
                note.textContent = ` ${x.bemerkung}`;
                details.append(noteLabel, note);
            }

            const action = document.createElement("button");
            action.className = "_ba";
            if (isDeletionRequest) {
                action.textContent = "Eintrag behalten";
                action.onclick = () => window._showDeleteModal(x.id, "reject_entry_deletion", `den Eintrag vom ${formattedDate}`);
            } else {
                action.textContent = "✓ Jetzt Freigeben";
                action.onclick = () => window._approveEntry(x.id, action, x._requestTable);
            }
            i.append(header, details, action);
            listContainer.appendChild(i);
        });
    } else {
        listContainer.innerHTML = `<li style="text-align:center;color:#7f8c8d;padding:20px;">Keine offenen Anfragen vorhanden.</li>`;
    }
}

window._approveEntry = async function(id, btn, table = "entries") {
    if (btn) { btn.disabled = true; btn.innerHTML = `<span class="_spinner"></span>`; }
    const card = document.getElementById(`card_${id}`);
    if (card) card.classList.add("_card_dismiss");
    setTimeout(async () => {
        const { data, error } = await window._c.from(table).update({ status: 'bestätigt' })
            .eq('id', id).eq('status', 'offen').select('id');
        if (error || !data?.length) {
            if (card) card.classList.remove("_card_dismiss");
            if (btn) {
                btn.disabled = false;
                btn.textContent = "✓ Jetzt Freigeben";
            }
            console.error("Eintrag konnte nicht freigegeben werden:", error || new Error("Eintrag ist nicht mehr offen."));
            _toast(`Eintrag konnte nicht freigegeben werden: ${error?.message || "Eintrag ist nicht mehr offen."}`, "error");
            return;
        }
        _toast(table === "Stundenauswertung" ? "Dienst-Nachmeldung erfolgreich freigegeben!" : "Eintrag erfolgreich freigegeben!", "success");
        _refreshOpenRequests();
    }, 350);
};

function _triggerConfetti() {
    for (let i = 0; i < 40; i++) {
        const p = document.createElement("div");
        p.className = "_confetti";
        p.style.left = Math.random() * 100 + "vw";
        p.style.backgroundColor = ["#f1c40f", "#2ecc71", "#3498db", "#e74c3c", "#9b59b6"][Math.floor(Math.random() * 5)];
        p.style.transform = `scale(${Math.random() * 0.7 + 0.3})`;
        p.style.animationDuration = (Math.random() * 2 + 1.5) + "s";
        document.body.appendChild(p);
        setTimeout(() => p.remove(), 3500);
    }
}

async function _getExportData() {
    const period = document.getElementById("_ex_period").value;
    if (!period) { _toast("Bitte wähle erst einen Zeitraum aus!", "error"); return null; }
    const { data: profiles } = await window._c.from('profiles').select('id,email');
    let query = window._c.from('entries').select('*');
    if (period !== "all") {
        const cutoff = new Date();
        cutoff.setMonth(cutoff.getMonth() - parseInt(period));
        query = query.gte('datum', cutoff.toISOString().split('T')[0]);
    }
    const userFilter = document.getElementById("_ms").value;
    if (userFilter !== "all") query = query.eq('user_id', userFilter);
    const { data: entries, error } = await query.order('datum', { ascending: false });
    if (error || !entries || entries.length === 0) { _toast("Keine Daten gefunden.", "error"); return null; }
    return entries.map(row => {
        const u = profiles.find(p => p.id === row.user_id);
        const dParts = row.datum.split('-');
        const formattedDate = `${dParts[2]}.${dParts[1]}.${dParts[0]}`;
        return { Datum: formattedDate, Email: u ? u.email : 'Unbekannt', Typ: row.typ || 'Training', Schießstand: row.schiessstand, Disziplin: row.disziplin, Waffe: row.waffe, Aufsicht: row.aufsicht, Gast: row.gastschuetze || '-', Status: row.status };
    });
}

document.getElementById("_xe").onclick = async () => {
    const data = await _getExportData();
    if (!data) return;
    const select = document.getElementById("_ms");
    const nameSuffix = select.value === "all" ? "Alle_Mitglieder" : select.options[select.selectedIndex].text.replace(/[^a-z0-9]/gi, '_');
    const ws = window.XLSX.utils.json_to_sheet(data);
    const wb = window.XLSX.utils.book_new();
    window.XLSX.utils.book_append_sheet(wb, ws, "Schießnachweis");
    window.XLSX.writeFile(wb, `SSV_Export_${nameSuffix}_${new Date().toISOString().split('T')[0]}.xlsx`);
    _toast("Excel-Export erfolgreich gestartet!", "success");
};

document.getElementById("_pdf").onclick = async () => {
    const data = await _getExportData();
    if (!data) return;
    const select = document.getElementById("_ms");
    const email = select.options[select.selectedIndex].text;
    const nameSuffix = select.value === "all" ? "Alle_Mitglieder" : email.replace(/[^a-z0-9]/gi, '_');
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF('l', 'mm', 'a4');
    doc.text(`SSV Schmidhausen Export - ${email}`, 14, 15);
    doc.autoTable({ head: [Object.keys(data[0])], body: data.map(v => Object.values(v)), startY: 20 });
    doc.save(`SSV_Export_${nameSuffix}_${new Date().toISOString().split('T')[0]}.pdf`);
    _toast("PDF-Export erfolgreich generiert!", "success");
};

function _injectPremiumStyles() {
    if (document.getElementById("_premium_styles")) return;
    const s = document.createElement("style");
    s.id = "_premium_styles";
    s.innerHTML = `
        ._toast{position:fixed;bottom:-100px;left:50%;transform:translateX(-50%);padding:12px 20px;border-radius:8px;color:#fff;font-weight:bold;font-size:0.95em;z-index:10000;box-shadow:0 4px 15px rgba(0,0,0,0.2);transition:bottom 0.35s cubic-bezier(0.175,0.885,0.32,1.275),opacity 0.3s;opacity:0;min-width:280px;text-align:center;}
        ._toast_show{bottom:25px;opacity:1;}
        ._toast_success{background-color:#2ecc71;}
        ._toast_error{background-color:#e74c3c;}
        ._toast_info{background-color:#3498db;}
        ._btn_icon_delete {
            background: #e74c3c; color: white; border: none; border-radius: 6px;
            width: 32px; height: 32px; font-size: 1.1em; cursor: pointer;
            display: inline-flex; align-items: center; justify-content: center;
            transition: background 0.2s, transform 0.1s;
            box-shadow: 0 2px 5px rgba(0,0,0,0.2);
        }
        ._btn_icon_delete:hover { background: #c0392b; transform: scale(1.05); }
        ._btn_icon_delete:active { transform: scale(0.95); }
        ._btn_toggle_older {
            background: #fff; color: #7f8c8d; border: 1px dashed #ccc;
            padding: 8px 20px; border-radius: 20px; cursor: pointer;
            font-size: 0.85em; transition: all 0.3s; display: inline-block; margin: 10px 0;
        }
        ._btn_toggle_older:hover { border-color: #3498db; color: #3498db; background: #f0f7ff; }
    `;
    document.head.appendChild(s);
}